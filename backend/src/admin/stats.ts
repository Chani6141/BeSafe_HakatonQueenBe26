import type { Express } from 'express';
import { AdminStatsQuerySchema, AdminStatsResponseSchema } from '@besafe/shared';
import { validateQuery, parsedQuery } from '../middleware/validateQuery';
import type { AdminDeps } from './types';

// $1 from (inclusive), $2 to (exclusive), both on the time the event was created.
// flagCount counts events (one per event whatever the number of rules). reportCount counts the
// reported ones in the same window. topRule counts each event once per rule it matched
// (flag_event_rules has one row per event and rule); ties go to the smaller ASCII ruleId.
const getStats = `
    WITH f AS (
        SELECT "eventId", severity, "reportedAt" FROM flag_events
        WHERE ($1::timestamptz IS NULL OR "createdAt" >= $1::timestamptz)
          AND ($2::timestamptz IS NULL OR "createdAt" < $2::timestamptz)
    ), totals AS (
        SELECT count(*)::int AS "flagCount",
               (count(*) FILTER (WHERE "reportedAt" IS NOT NULL))::int AS "reportCount",
               (count(*) FILTER (WHERE severity = 'low'))::int AS low,
               (count(*) FILTER (WHERE severity = 'medium'))::int AS medium,
               (count(*) FILTER (WHERE severity = 'high'))::int AS high
        FROM f
    ), top AS (
        SELECT l."ruleId", count(*)::int AS hits
        FROM flag_event_rules l JOIN f ON f."eventId" = l."eventId"
        GROUP BY l."ruleId" ORDER BY hits DESC, l."ruleId" COLLATE "C" LIMIT 1
    )
    SELECT totals.*, top."ruleId" AS "topRuleId", top.hits AS "topRuleCount"
    FROM totals LEFT JOIN top ON true`;

interface Row {
    flagCount: number;
    reportCount: number;
    low: number;
    medium: number;
    high: number;
    topRuleId: string | null;
    topRuleCount: number | null;
}

export function registerAdminStats(app: Express, deps: AdminDeps) {
    app.get('/admin/stats', validateQuery(AdminStatsQuerySchema), async (req, res) => {
        const query = parsedQuery(res, AdminStatsQuerySchema);
        const [row] = await deps.query(getStats, [query.from ?? null, query.to ?? null]) as Row[];

        // An empty window gives zeros and topRule null. The schema also checks that the numbers agree.
        res.json(AdminStatsResponseSchema.parse({
            flagCount: row.flagCount,
            reportCount: row.reportCount,
            bySeverity: { low: row.low, medium: row.medium, high: row.high },
            topRule: row.topRuleId === null ? null : { ruleId: row.topRuleId, count: row.topRuleCount }
        }));
    });
}
