import type { Express } from 'express';
import { AnalyzeRequestSchema, type RulesResponse } from '@besafe/shared';
import { clientKey } from '../admin/loginLimiter';
import { noStore } from '../admin/noStore';
import { validateBody } from '../middleware/validateBody';
import { createAnalysisService, type AnalysisOptions } from './analysisService';
import { localVerdict } from './verdict';

interface Dependencies extends AnalysisOptions {
    model?: 'gpt-6-luna' | 'omni-moderation-latest';
    getRules: () => Promise<RulesResponse>;
    requestsPerMinute: number;
}

export function registerAnalysis(app: Express, deps: Dependencies) {
    const analyze = createAnalysisService(deps);
    const now = deps.now ?? Date.now;
    const counts = new Map<string, number>();
    let resetAt = now() + 60000;

    app.post('/analyze', noStore, (req, res, next) => {
        const time = now();
        if (time >= resetAt) {
            counts.clear();
            resetAt = time + 60000;
        }
        const address = clientKey(req.ip);
        const count = counts.get(address) ?? 0;
        if (count >= deps.requestsPerMinute || (!count && counts.size >= 10000)) {
            res.set('Retry-After', String(Math.ceil((resetAt - time) / 1000))).status(429).end();
            return;
        }
        counts.set(address, count + 1);
        next();
    }, validateBody(AnalyzeRequestSchema), async (req, res) => {
        const rules = await deps.getRules();
        res.locals.aiModel = deps.model;
        const result = await analyze(req.body, rules, false, status => {
            res.locals.aiProviderStatus = status;
        });
        // An admin may have disabled a matched rule while the model was running.
        const current = await deps.getRules();
        res.json(current.rulesVersion === rules.rulesVersion ? result : await localVerdict(req.body, current.items));
    });
    return analyze;
}
