import type { Express } from 'express';
import { ReportRequestSchema, RuleSchema, type ReportRequest } from '@besafe/shared';
import { orderedMatches } from '../prisma/data';
import { createReportExcerpt } from './excerpt';
import { ApiError } from './middleware/errorHandler';
import { validateBody } from './middleware/validateBody';

// Only static statements with separate bound parameters reach the DB adapter.
type Query = (sql: string, params: string[]) => Promise<unknown[]>;
type Transaction = (work: (query: Query) => Promise<void>) => Promise<void>;

const readRules = `
    SELECT r."ruleId", category, severity, "patternsByLanguage",
           "explanationsByLanguage", "alternativesByLanguage"
    FROM jsonb_to_recordset($1::jsonb) AS m("ruleId" text, "matchOrder" int)
    JOIN rules r USING ("ruleId")
    ORDER BY m."matchOrder" FOR SHARE OF r`;

async function saveReport(query: Query, report: ReportRequest, eventId: string) {
    const { submissionId, source, matchedRuleIds, text } = report;
    const links = JSON.stringify(orderedMatches(matchedRuleIds));

    // Serialize retries even when there is no event row yet.
    await query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))::text', [submissionId]);
    const [prior] = await query(`
        SELECT e."eventId" = $2 AND e.source = $3::"Source" AND
            (SELECT jsonb_agg("ruleId" ORDER BY "matchOrder") FROM flag_event_rules
             WHERE "eventId" = e."eventId") = $4::jsonb AS compatible
        FROM flag_events e WHERE "submissionId" = $1`,
        [submissionId, eventId, source, JSON.stringify(matchedRuleIds)]);
    if (prior) {
        if (!(prior as { compatible: boolean }).compatible) throw new ApiError(400);
        return;
    }

    const rows = await query(readRules, [links]);
    if (rows.length !== matchedRuleIds.length) throw new ApiError(400);
    const rules = rows.map(row => RuleSchema.parse(row));
    const { detectLanguage, normalize } = await import('@besafe/rule-engine');
    const language = detectLanguage(normalize(text));
    const excerpt = await createReportExcerpt(text, rules);
    if (!excerpt.trim() || excerpt.includes('\0')) throw new ApiError(400);

    // T08 may have committed while the report was being prepared. The unique
    // event key arbitrates creation; a separate statement sees the winning row.
    const created = await query(`
        INSERT INTO flag_events ("eventId", source, language, severity, "submissionId", excerpt, "reportedAt")
        VALUES ($1, $2::"Source", $3::"Language",
            (SELECT max(severity) FROM rules WHERE "ruleId" IN
                (SELECT "ruleId" FROM jsonb_to_recordset($4::jsonb) AS m("ruleId" text))),
            $5, $6, now())
        ON CONFLICT ("eventId") DO NOTHING RETURNING "eventId"`,
        [eventId, source, language, links, submissionId, excerpt]);

    if (created.length) {
        await query(`
            INSERT INTO flag_event_rules ("eventId", "ruleId", "matchOrder")
            SELECT $1, "ruleId", "matchOrder"
            FROM jsonb_to_recordset($2::jsonb) AS m("ruleId" text, "matchOrder" int)`,
            [eventId, links]);
        return;
    }

    const [existing] = await query(`
        SELECT "reportedAt" FROM flag_events e
        WHERE e."eventId" = $1 AND source = $2::"Source"
          AND (SELECT jsonb_agg("ruleId" ORDER BY "matchOrder")
               FROM flag_event_rules WHERE "eventId" = e."eventId") = $3::jsonb
        FOR UPDATE`, [eventId, source, JSON.stringify(matchedRuleIds)]);
    if (!existing) throw new ApiError(400);
    if ((existing as { reportedAt: Date | null }).reportedAt) return;
    await query(`
        UPDATE flag_events SET "submissionId" = $2, excerpt = $3, "reportedAt" = clock_timestamp()
        WHERE "eventId" = $1 RETURNING "eventId"`, [eventId, submissionId, excerpt]);
}

export function registerReports(app: Express, transaction: Transaction) {
    app.post('/reports', validateBody(ReportRequestSchema), async (req, res) => {
        const report: ReportRequest = req.body;
        const eventId = report.eventId ?? report.submissionId;
        await transaction(query => saveReport(query, report, eventId));
        res.json({ reported: true, eventId });
    });
}
