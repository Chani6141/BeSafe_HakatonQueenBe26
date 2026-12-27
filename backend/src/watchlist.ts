import { createHash, createHmac, randomUUID } from 'node:crypto';
import type { Express, RequestHandler } from 'express';
import {
    AdminWatchlistPatchSchema, AdminWatchlistQuerySchema, AdminWatchlistResponseSchema,
    WatchlistIncidentRequestSchema, type AnalyzeRequest, type AnalyzeResponse, type Category,
    type WatchlistIncidentRequest
} from '@besafe/shared';
import { clientKey } from './admin/loginLimiter';
import { noStore } from './admin/noStore';
import { SESSION_COOKIE } from './admin/session';
import type { Query, Transaction } from './admin/types';
import { ApiError } from './middleware/errorHandler';
import { validateBody } from './middleware/validateBody';
import { validateQuery, parsedQuery } from './middleware/validateQuery';
import { redactPersonalInfo } from './redaction';

interface Dependencies {
    demoReview?: boolean;
    enabled: boolean;
    secret: string;
    query: Query;
    transaction: Transaction;
    analyze: (input: AnalyzeRequest) => Promise<Pick<AnalyzeResponse, 'confidence'> & {
        detection: { category: Category } | null
    }>;
}

// Grooming signals or unwanted sexual content name the sender (product decision, 23 Dec 2026).
const WATCHLIST_CATEGORIES: readonly Category[] = ['grooming_signals', 'sexual_content'];

// Leave a margin for the hourly sweep even if one run fails.
export async function sweepWatchlist(query: Query) {
    await query("DELETE FROM watch_incidents WHERE seen <= now() - interval '717 hours'", []);
    await query(`DELETE FROM watch_entries e WHERE NOT EXISTS
        (SELECT 1 FROM watch_incidents i WHERE i.entry=e.id)`, []);
    await query('DELETE FROM watch_grants WHERE COALESCE(demo_until,expires) <= now()', []);
}

const active = "seen > now() - interval '717 hours'";

export function registerWatchlist(app: Express, deps: Dependencies) {
    const { query, transaction } = deps;
    const key = (...parts: string[]) => createHmac('sha256', deps.secret)
        .update(JSON.stringify(['watchlist', ...parts])).digest('hex');

    const counts = new Map<string, number>();
    let reset = 0;
    function limit(id: string, max: number) {
        if (Date.now() >= reset) {
            counts.clear();
            reset = Date.now() + 60000;
        }
        const count = counts.get(id) ?? 0;
        if (count >= max || (!count && counts.size >= 10000)) return false;
        counts.set(id, count + 1);
        return true;
    }

    // The existing /admin gate validates the session before this additional case grant.
    function authorize(review: boolean): RequestHandler {
        return async (req, res, next) => {
            if (!deps.enabled || !req.secure) throw new ApiError(403);
            if (!review && !limit('ip:' + clientKey(req.ip), 60)) {
                res.status(429).end();
                return;
            }
            const token = review
                ? req.headers.cookie?.split(';').map(v => v.trim())
                    .find(v => v.startsWith(SESSION_COOKIE + '='))?.slice(SESSION_COOKIE.length + 1)
                : /^Bearer ([A-Za-z0-9_-]{43,128})$/i.exec(req.headers.authorization ?? '')?.[1];
            if (!token) throw new ApiError(401);
            const digest = createHash('sha256').update(token).digest('hex');
            // Only renew existing demo rows. Logout and operator deletion must win over retries.
            const demo = review && !!deps.demoReview;
            if (demo) {
                await query(`UPDATE watch_grants SET expires=LEAST(now()+interval '15 minutes',demo_until)
                    WHERE digest=$1 AND demo_until>now() AND expires<demo_until
                    AND expires<=now()+interval '5 minutes'`, [digest]);
            }
            const [grant] = await query(`SELECT principal, scope FROM watch_grants
                WHERE digest=$1 AND expires>now() AND (demo_until IS NULL OR $2)`,
                [digest, demo]) as { principal: string; scope: string }[];
            if (!grant) throw new ApiError(review ? 403 : 401);
            if (grant.scope !== (review ? 'watchlist:review' : 'watchlist:incident')) throw new ApiError(403);
            if (!review && !limit('enrollment:' + grant.principal, 12)) {
                res.status(429).end();
                return;
            }
            res.locals.reviewer = digest;
            next();
        };
    }

    const eventCheck = 'SELECT 1 FROM flag_events WHERE "eventId"=$1 AND source::text=$2';
    // Serialize entry creation and corrections, keeping model calls outside the lock.
    const lock = (run: Query) => run('LOCK TABLE watch_incidents IN SHARE ROW EXCLUSIVE MODE', []);

    app.post('/watchlist/incidents', noStore, authorize(false), validateBody(WatchlistIncidentRequestSchema),
        async (req, res) => {
            const input: WatchlistIncidentRequest = req.body;
            const { source, eventId, languageHint } = input;
            const username = input.username.toLowerCase();
            const text = redactPersonalInfo(input.text).trim();
            if (!text || text.includes('\0')) throw new ApiError(400);
            const event = [eventId, source];
            if (!(await query(eventCheck, event)).length) throw new ApiError(400);
            const eventKey = key('event', eventId);
            const messageKey = key('message', username, text.normalize().replace(/\s+/g, ' '));
            const result = await deps.analyze({ text, source, languageHint });
            const category = result.detection?.category;
            if (category && WATCHLIST_CATEGORIES.includes(category) && result.confidence >= 0.75 && result.confidence <= 1) {
                await transaction(async run => {
                    await lock(run);
                    if (!(await run(eventCheck + ' FOR SHARE', event)).length) return;
                    if ((await run('SELECT 1 FROM watch_incidents WHERE event_key=$1 OR message_key=$2',
                        [eventKey, messageKey])).length) return;
                    await run(`INSERT INTO watch_entries (id,username) VALUES ($1,$2)
                        ON CONFLICT (username) DO NOTHING`, [randomUUID(), username]);
                    await run(`INSERT INTO watch_incidents (event_key,message_key,entry,source,confidence,excerpt)
                        SELECT $1,$2,id,$4,$5,$6 FROM watch_entries WHERE username=$3`,
                        [eventKey, messageKey, username, source, result.confidence,
                            Array.from(text).slice(0, 250).join('')]);
                });
            }
            res.status(204).end();
        });

    app.get('/admin/watchlist', authorize(true), validateQuery(AdminWatchlistQuerySchema), async (_, res) => {
        const { cursor } = parsedQuery(res, AdminWatchlistQuerySchema);
        const encode = (id: string) => id + key('cursor', res.locals.reviewer, id).slice(0, 28);
        const after = cursor?.slice(0, 36) ?? '';
        if (cursor && cursor !== encode(after)) throw new ApiError(400);
        const rows = await query(`SELECT entry AS id, username, max(confidence) AS confidence,
                count(*)::int AS "incidentCount", min(seen) AS first, max(seen) AS last,
                (array_agg(excerpt ORDER BY seen DESC,event_key))[1] AS "maskedExcerpt"
            FROM watch_incidents JOIN watch_entries ON entry=watch_entries.id WHERE entry > $1 AND ${active}
            GROUP BY entry,username ORDER BY entry LIMIT 21`, [after]) as {
                id: string; confidence: number; first: Date; last: Date
            }[];
        const entries = rows.slice(0, 20).map(({ first, last, ...row }) => ({
            ...row, firstSeen: first.toISOString(), lastSeen: last.toISOString(),
            classificationSource: 'ai', attributionStatus: 'unverified',
            riskLevel: row.confidence >= .95 ? 'critical' : row.confidence >= .90 ? 'high_risk' : 'suspected'
        }));
        res.json(AdminWatchlistResponseSchema.parse({
            entries, nextCursor: rows.length > 20 ? encode(rows[19]!.id) : null
        }));
    });

    app.patch('/admin/watchlist', authorize(true), validateBody(AdminWatchlistPatchSchema), async (req, res) => {
        const { id, action } = req.body;
        const found = await transaction(async run => {
            await lock(run);
            const exists = await run('SELECT 1 FROM watch_incidents WHERE entry=$1 AND ' + active + ' LIMIT 1', [id]);
            if (!exists.length) return false;
            if (action === 'dismiss') {
                await run(`UPDATE watch_incidents SET entry=NULL,source=NULL,confidence=NULL,excerpt=NULL
                    WHERE entry=$1`, [id]);
            }
            await run('DELETE FROM watch_entries WHERE id=$1', [id]);
            return true;
        });
        res.status(found ? 204 : 404).end();
    });
}
