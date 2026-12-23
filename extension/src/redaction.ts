/**
 * Masking of phone numbers, emails and @usernames, the same code the server runs
 * (packages/shared/src/redaction.ts). Imported by path, so the extension bundles it without Zod.
 */
export { MASK, redactPersonalInfo, redactWithFocus } from "../../packages/shared/src/redaction";
