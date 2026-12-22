import type { Express } from 'express';
import { AdminReportsQuerySchema, AdminReportsResponseSchema, type AdminEvent } from '@besafe/shared';
import { validateQuery, parsedQuery } from '../middleware/validateQuery';
import type { AdminDeps } from './types';

// One statement, so the total and the page come from the same snapshot even when the page is empty
// (the LEFT JOIN keeps one row that carries the total). All filters are AND-ed, and an event is one
// row of flag_events: the rule filter uses EXISTS, so an event with several rules is never counted twice.
//   $1 reportedOnly  $2 ruleId  $3 severity  $4 source  $5 from (inclusive)  $6 to (exclusive)
//   $7 limit  $8 offset
// Times are the stored UTC instants, written as ISO 8601 with Z (to_char does not depend on the
// session time zone or the driver). matchedRuleIds follow matchOrder, the order the extension sent.
const timestamp = (column: string) =>
    `to_char(${column} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`;

const listReports = `
    WITH filtered AS (
        SELECT e."eventId", e."createdAt", e.source, e.language, e.severity, e."reportedAt", e.excerpt
        FROM flag_events e
        WHERE (NOT $1::boolean OR e."reportedAt" IS NOT NULL)
          AND ($2::text IS NULL OR EXISTS (
              SELECT 1 FROM flag_event_rules l WHERE l."eventId" = e."eventId" AND l."ruleId" = $2::text))
          AND ($3::text IS NULL OR e.severity::text = $3::text)
          AND ($4::text IS NULL OR e.source::text = $4::text)
          AND ($5::timestamptz IS NULL OR e."createdAt" >= $5::timestamptz)
          AND ($6::timestamptz IS NULL OR e."createdAt" < $6::timestamptz)
    ), total AS (
        SELECT count(*)::int AS n FROM filtered
    ), page AS (
        SELECT * FROM filtered ORDER BY "createdAt" DESC, "eventId" COLLATE "C" LIMIT $7::int OFFSET $8::bigint
    )
    SELECT total.n AS total, page."eventId", ${timestamp('page."createdAt"')} AS "createdAt",
           page.source, page.language, page.severity,
           ${timestamp('page."reportedAt"')} AS "reportedAt", page.excerpt,
           (SELECT COALESCE(json_agg(l."ruleId" ORDER BY l."matchOrder"), '[]'::json)
              FROM flag_event_rules l WHERE l."eventId" = page."eventId") AS "matchedRuleIds"
    FROM total LEFT JOIN page ON true
    ORDER BY page."createdAt" DESC NULLS LAST, page."eventId" COLLATE "C"`;

interface Row {
    total: number;
    eventId: string | null;
    createdAt: string;
    source: AdminEvent['source'];
    language: AdminEvent['language'];
    severity: AdminEvent['severity'];
    reportedAt: string | null;
    excerpt: string | null;
    matchedRuleIds: string[];
}

// The excerpt is added only to events a user reported. An automatic flag never carries one, not even
// an empty one, whatever the row holds.
function toEvent(row: Row): AdminEvent {
    const { eventId, createdAt, source, language, severity, matchedRuleIds } = row;
    const event = { eventId, createdAt, source, language, severity, matchedRuleIds };

    return (row.reportedAt === null
        ? { ...event, reportedAt: null }
        : { ...event, reportedAt: row.reportedAt, excerpt: row.excerpt }) as AdminEvent;
}

export function registerAdminReports(app: Express, deps: AdminDeps) {
    app.get('/admin/reports', validateQuery(AdminReportsQuerySchema), async (req, res) => {
        const query = parsedQuery(res, AdminReportsQuerySchema);
        const rows = await deps.query(listReports, [
            query.reportedOnly, query.ruleId ?? null, query.severity ?? null, query.source ?? null,
            query.from ?? null, query.to ?? null, query.limit, query.offset
        ]) as Row[];

        // Checks every item (reported ones need an excerpt, unreported ones must not have one).
        res.json(AdminReportsResponseSchema.parse({
            total: rows[0]?.total ?? 0,
            items: rows.filter(row => row.eventId !== null).map(toEvent)
        }));
    });
}
