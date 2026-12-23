import { isDeepStrictEqual } from 'node:util';
import type { Express, Request } from 'express';
import {
    AdminRuleParamsSchema,
    AdminRuleSchema,
    AdminRuleUpdateSchema,
    AdminRulesResponseSchema,
    type AdminRule,
    type AdminRuleUpdate
} from '@besafe/shared';
import { ApiError } from '../middleware/errorHandler';
import { validateBody } from '../middleware/validateBody';
import type { AdminDeps } from './types';

// Only static SQL reaches the database; every request value is a separate parameter.
const columns = `"ruleId", category, severity, active, "patternsByLanguage",
    "explanationsByLanguage", COALESCE("readerExplanationsByLanguage", "explanationsByLanguage") AS "readerExplanationsByLanguage", "alternativesByLanguage"`;

// All rules, active or not, in the same order GET /rules uses: sortOrder, then ASCII ruleId.
const listRules = `SELECT ${columns} FROM rules ORDER BY "sortOrder", "ruleId" COLLATE "C"`;

// Locks the row until the transaction ends, so two edits of one rule happen one after the other
// and the second starts from what the first saved.
const lockRule = `SELECT ${columns} FROM rules WHERE "ruleId" = $1 FOR UPDATE`;

// ONE statement per edit. The database trigger raises rulesVersion by 1 for each row written,
// so the version is never touched from here. updatedAt is not maintained by the database.
const saveRule = `UPDATE rules SET category = $2::"Category", severity = $3::"Severity", active = $4::boolean,
    "patternsByLanguage" = $5::jsonb, "explanationsByLanguage" = $6::jsonb,
    "alternativesByLanguage" = $7::jsonb, "readerExplanationsByLanguage" = $8::jsonb, "updatedAt" = now()
    WHERE "ruleId" = $1 RETURNING ${columns}`;

// The database refuses a write that would leave more than 50 active rules with SQLSTATE 23514.
// The raw pg driver reports it as `code`; Prisma wraps it (P2010) and keeps it in `meta.code`.
export function isCheckViolation(error: unknown): boolean {
    const { code, meta } = (error ?? {}) as { code?: unknown; meta?: { code?: unknown } };

    return code === '23514' || meta?.code === '23514';
}

function ruleIdOf(req: Request): string {
    const params = AdminRuleParamsSchema.safeParse(req.params);
    if (!params.success) throw new ApiError(400);

    return params.data.ruleId;
}

export function registerAdminRules(app: Express, deps: AdminDeps) {
    app.get('/admin/rules', async (req, res) => {
        const items = await deps.query(listRules, []);

        // Checks every rule and the whole list (unique IDs, at most 50 active) before sending.
        res.json(AdminRulesResponseSchema.parse({ items }));
    });

    app.patch('/admin/rules/:ruleId', validateBody(AdminRuleUpdateSchema), async (req, res) => {
        const ruleId = ruleIdOf(req);
        const update: AdminRuleUpdate = req.body;

        let outcome: { rule: AdminRule; changed: boolean };
        try {
            outcome = await deps.transaction(async query => {
                const [row] = await query(lockRule, [ruleId]);
                if (!row) throw new ApiError(404);
                const current = AdminRuleSchema.parse(row);

                // Each supplied map replaces the stored one in full. ruleId can never be supplied
                // (the update schema has no such key) and always comes from the stored rule.
                const merged = AdminRuleSchema.safeParse({ ...current, ...update });
                if (!merged.success) throw new ApiError(400);

                // Nothing changes: no write, so no new updatedAt and no new rulesVersion.
                if (isDeepStrictEqual(merged.data, current)) return { rule: current, changed: false };

                const rule = merged.data;
                const [saved] = await query(saveRule, [
                    ruleId, rule.category, rule.severity, rule.active,
                    JSON.stringify(rule.patternsByLanguage),
                    JSON.stringify(rule.explanationsByLanguage),
                    JSON.stringify(rule.alternativesByLanguage),
                    JSON.stringify(rule.readerExplanationsByLanguage ?? rule.explanationsByLanguage)
                ]);

                return { rule: AdminRuleSchema.parse(saved), changed: true };
            });
        } catch (error) {
            // Checked after the rollback: the edit would have left more than 50 active rules.
            if (isCheckViolation(error)) throw new ApiError(400);
            throw error;
        }

        if (outcome.changed) {
            try {
                await deps.reloadRules();
            } catch {
                // The edit is already committed, so the answer is still 200. A failed reload clears the
                // GET /rules cache by itself (see reloadRules in extension.ts), so the next GET /rules
                // reads the database again. Nothing stale is served in the meantime.
            }
        }

        res.json(outcome.rule);
    });
}
