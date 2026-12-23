import type { Express } from 'express';
import { EventRequestSchema, RulesResponseSchema, type EventRequest, type RulesResponse } from '@besafe/shared';
import { activeRules, orderedMatches } from '../prisma/data';
import { validateBody } from './middleware/validateBody';
import { ApiError } from './middleware/errorHandler';

// Read both parts of the cache from the same PostgreSQL snapshot.
const readRules = `SELECT "rulesVersion", ARRAY_TO_JSON(ARRAY(
    SELECT row_to_json(r) FROM (${activeRules}) r
)) AS items FROM rules_version WHERE id = 1`;

// A single statement makes the event and all links atomic. Only static SQL is
// passed to Prisma; all request values are bound separately as parameters.
const recordEvent = `
    WITH matches AS (
        SELECT m.*, r.severity
        FROM jsonb_to_recordset($4::jsonb) AS m("ruleId" text, "matchOrder" int)
        JOIN rules r USING ("ruleId")
    ), summary AS (
        SELECT count(*) = jsonb_array_length($4::jsonb) AS valid,
               max(severity) AS severity FROM matches
    ), created AS (
        INSERT INTO flag_events ("eventId", source, language, severity)
        SELECT $1, $2::"Source", $3::"Language", severity FROM summary WHERE valid
        ON CONFLICT ("eventId") DO NOTHING
        RETURNING "eventId"
    ), targets AS (
        SELECT "eventId" FROM created
        UNION ALL
        SELECT e."eventId" FROM flag_events e
        WHERE e."eventId" = $1 AND e."reportedAt" IS NOT NULL AND e.source = $2::"Source"
          AND (SELECT valid FROM summary)
          -- Never combine two incompatible rankings on a report-first replay.
          AND NOT EXISTS (
              SELECT "ruleId", "matchOrder" FROM flag_event_rules WHERE "eventId" = e."eventId"
              EXCEPT
              SELECT "ruleId", "matchOrder" FROM matches
          )
    ), linked AS (
        INSERT INTO flag_event_rules ("eventId", "ruleId", "matchOrder")
        SELECT t."eventId", m."ruleId", m."matchOrder" FROM targets t CROSS JOIN matches m
        ON CONFLICT DO NOTHING
    )
    SELECT valid FROM summary`;

type Query = (sql: string, params: string[]) => Promise<unknown[]>;

export function registerExtensionRoutes(app: Express, query: Query) {
    let cached: Promise<RulesResponse> | undefined;

    // Call after committing an admin rule edit. A failed load must be retryable.
    function reloadRules() {
        const loading = query(readRules, [])
            .then(([row]) => RulesResponseSchema.parse(row))
            .catch(error => {
                if (cached === loading) cached = undefined;
                throw error;
            });
        cached = loading;
        return loading;
    }

    const getRules = () => cached ?? reloadRules();

    app.get('/rules', async (req, res) => {
        const rules = await getRules();
        res.set('ETag', `"${rules.rulesVersion}"`);
        if (req.fresh) return res.status(304).end();
        res.json(rules);
    });

    app.post('/events', validateBody(EventRequestSchema), async (req, res) => {
        const { eventId, source, language, matchedRuleIds }: EventRequest = req.body;
        const [result] = await query(recordEvent, [
            eventId, source, language, JSON.stringify(orderedMatches(matchedRuleIds))
        ]);
        if (!result || typeof result !== 'object' || !('valid' in result) || typeof result.valid !== 'boolean') {
            throw new ApiError(500);
        }
        if (!result.valid) throw new ApiError(400);
        res.status(204).end();
    });

    return { reloadRules, getRules };
}
