import { createHash, randomUUID } from 'node:crypto';
import type { AnalyzeRequest, AnalyzeResponse, Category, RulesResponse } from '@besafe/shared';
import { ApiError } from '../middleware/errorHandler';
import { redactPersonalInfo } from '../redaction';
import type { Classifier, Stage } from './localClassifier';
import type { GuidedModeration, Moderator } from './openai';
import { localVerdict, validateVerdict } from './verdict';

export interface AnalysisOptions {
    classify?: Classifier;
    moderate?: Moderator;
    timeoutMs: number;
    cacheTtlMs: number;
    escalationThreshold: number;
    callsPerMinute: number;
    now?: () => number;
}

const MAX_CACHED = 500;
const MAX_LOCAL_IN_FLIGHT = 32;
const MAX_HYBRID_IN_FLIGHT = 32;

// Fixed values only. Never include message content, labels or provider error details.
type ProviderStatus = 'disabled' | 'skipped' | 'cache' | 'shared' | 'limited' |
    'pending' | 'completed' | 'timeout' | 'failed' | 'cancelled' |
    'unauthorized' | 'forbidden' | 'not_found' | 'rate_limited' | 'bad_request';
type Trace = (status: ProviderStatus) => void;

function providerFailure(error: unknown): ProviderStatus {
    if (error && typeof error === 'object' && 'status' in error) {
        switch (error.status) {
            case 400: return 'bad_request';
            case 401: return 'unauthorized';
            case 403: return 'forbidden';
            case 404: return 'not_found';
            case 429: return 'rate_limited';
        }
    }
    return 'failed';
}

export function createAnalysisService(options: AnalysisOptions) {
    const { classify, moderate, timeoutMs, cacheTtlMs, escalationThreshold, callsPerMinute, now = Date.now } = options;
    const cache = new Map<string, { expires: number; result: AnalyzeResponse; timer: NodeJS.Timeout }>();
    const pending = new Map<string, Promise<AnalyzeResponse>>();
    // Bound total work while reserving local capacity for a provider slowdown.
    const pendingLimit = MAX_LOCAL_IN_FLIGHT + (moderate ? MAX_HYBRID_IN_FLIGHT : 0);
    let remaining = callsPerMinute;
    let resetAt = now() + 60000;

    function forget(key: string) {
        clearTimeout(cache.get(key)?.timer);
        cache.delete(key);
    }

    function remember(key: string, result: AnalyzeResponse) {
        if (!cacheTtlMs) return;
        if (cache.size >= MAX_CACHED) forget(cache.keys().next().value as string);
        // Expire even when a deployment stops receiving traffic.
        const timer = setTimeout(() => cache.delete(key), cacheTtlMs).unref();
        cache.set(key, { result, expires: now() + cacheTtlMs, timer });
    }

    // Count one outbound call per uncached input, regardless of local review.
    async function moderateText(request: AnalyzeRequest, signal: AbortSignal, trace: Trace): Promise<GuidedModeration | undefined> {
        if (!moderate) return undefined;
        if (now() >= resetAt) {
            remaining = callsPerMinute;
            resetAt = now() + 60000;
        }
        if (remaining <= 0 || pending.size >= MAX_HYBRID_IN_FLIGHT) {
            trace('limited');
            return undefined;
        }
        remaining--;
        trace('pending');
        const onAbort = () => trace(signal.reason === 'local-error' ? 'cancelled' : 'timeout');
        signal.addEventListener('abort', onAbort, { once: true });
        try {
            const outcome = await moderate(request.text, signal, request.source);
            if (!signal.aborted) trace('completed');
            return 'categories' in outcome ? outcome : { categories: outcome };
        } catch (error) {
            if (!signal.aborted) trace(providerFailure(error));
            return undefined;
        } finally {
            signal.removeEventListener('abort', onAbort);
        }
    }

    // Finish the standalone local decision while Moderation is in flight.
    // A slow provider must not consume the time needed for local review.
    async function classifyText(local: Classifier, request: AnalyzeRequest, { items }: RulesResponse, trace: Trace) {
        const controller = new AbortController();
        const { signal } = controller;
        // Synchronous scoring can delay the timer until after promise continuations.
        const expiresAt = now() + timeoutMs;
        const checkDeadline = () => {
            if (now() >= expiresAt) controller.abort();
            signal.throwIfAborted();
        };
        const run = async (stage: Stage, supported?: ReadonlySet<Category>) => {
            checkDeadline();
            const verdict = validateVerdict(await local(stage, request, items, signal, supported), items);
            checkDeadline();
            return verdict;
        };
        const classifyLocally = async () => {
            const { result, needsReview } = await run('primary');
            const escalate = needsReview || result.confidence < escalationThreshold ||
                result.detection?.severity === 'high' || result.detection?.category === 'self_harm' ||
                result.severeSexualOffense;
            return escalate ? (await run('advanced')).result : result;
        };
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        const deadline = new Promise<undefined>(resolve => {
            signal.addEventListener('abort', () => resolve(undefined), { once: true });
        });
        try {
            const external = moderateText(request, signal, trace);
            const baseline = await Promise.race([classifyLocally(), deadline]);
            if (!baseline?.confidence) throw new Error('Local analysis unavailable');

            const provider = await Promise.race([external, deadline]);
            if (now() >= expiresAt) {
                controller.abort();
                return { result: baseline, cacheable: false };
            }
            // Offline results can be cached. A degraded hybrid result must not
            // prevent the next request from trying Moderation again.
            if (!provider) return { result: baseline, cacheable: !moderate };
            const { categories, guidance } = provider;
            let result = baseline;

            // Allow an independent category decision when local analysis is clean. Keep
            // the completed local result if this optional review fails or stalls.
            if (!baseline.detection && categories.size) {
                const combined = await Promise.race([
                    run('advanced', categories).catch(() => undefined), deadline
                ]);
                if (!combined?.result.confidence) return { result: baseline, cacheable: false };
                result = combined.result;
            }
            // Only replace prose for the selected category. Keep local routing, support and reporting decisions.
            const detection = result.detection;
            if (guidance && detection && result.guidance && detection.category !== 'self_harm' &&
                categories.has(detection.category)) {
                try {
                    result = validateVerdict({
                        ...result, needsReview: false,
                        detection: { ...detection, explanation: guidance.explanation },
                        guidance: { ...result.guidance, whatToDo: guidance.whatToDo }
                    }, items).result;
                } catch {
                    return { result, cacheable: false };
                }
            }
            return { result, cacheable: guidance !== null };
        } catch (error) {
            controller.abort('local-error');
            throw error;
        } finally {
            clearTimeout(timer);
        }
    }

    return async function analyze(request: AnalyzeRequest, rules: RulesResponse, fresh = false, trace: Trace = () => {}): Promise<AnalyzeResponse> {
        trace(moderate ? 'skipped' : 'disabled');
        const text = redactPersonalInfo(request.text);
        if (!text.trim()) throw new ApiError(400);
        if (!classify || !rules.items.length) return localVerdict(request, rules.items);

        // Never cache raw inputs, unvalidated output or infrastructure failures.
        const { source, languageHint } = request;
        const key = fresh ? randomUUID() : createHash('sha256').update(JSON.stringify([rules.rulesVersion, source, languageHint, text])).digest('hex');
        const hit = cache.get(key);
        if (hit && hit.expires > now()) {
            trace('cache');
            return hit.result;
        }
        if (hit) forget(key);
        let work = pending.get(key);
        if (work) {
            trace('shared');
        } else {
            if (pending.size >= pendingLimit) return localVerdict(request, rules.items);
            work = classifyText(classify, { ...request, text }, rules, trace).then(({ result, cacheable }) => {
                if (!fresh && cacheable) remember(key, result);
                return result;
            }).finally(() => pending.delete(key));
            pending.set(key, work);
        }
        try {
            return await work;
        } catch {
            return localVerdict(request, rules.items);
        }
    };
}
