// The masking moved to @besafe/shared, so the extension masks a text the same way before it
// sends it to /analyze (T22). The backend keeps importing it from here.
export { MASK, redactPersonalInfo, redactWithFocus } from '@besafe/shared';
