import type { AnalyzeResponse, RulesResponse } from "@besafe/shared";
import rules from "../../../docs/mocks/rules.response.json";
import safe from "../../../docs/mocks/analyze.safe.response.json";
import type { Api } from "./api";

/**
 * Answers from docs/mocks without a server (`npm run build:ext:mock`). Events and reports always
 * succeed, and the AI finds every text clean, so AI mode shows only what the rules found.
 */
export const mockApi: Api = {
  async getRules(savedVersion) {
    if (savedVersion === rules.rulesVersion) return { status: "unchanged" };
    return { status: "updated", response: rules as RulesResponse };
  },
  async sendEvent() {},
  async sendReport() {},
  async analyze() {
    return safe as AnalyzeResponse;
  },
  async reportIncident() {},
};
