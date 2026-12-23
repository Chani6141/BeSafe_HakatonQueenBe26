import type { AnalyzeResponse, RulesResponse } from "@besafe/shared";
import rules from "../../../docs/mocks/rules.response.json";
import analysis from "../../../docs/mocks/analyze.response.json";
import { ApiError, type Api } from "./api";

/** Answers from docs/mocks without a server (`npm run build:ext:mock`). Events and reports always succeed. */
export const mockApi: Api = {
  async getRules(savedVersion) {
    if (savedVersion === rules.rulesVersion) return { status: "unchanged" };
    return { status: "updated", response: rules as RulesResponse };
  },
  async sendEvent() {},
  async sendReport() {},
  async analyze({ source, text }) {
    if (source === "dm_draft") throw new ApiError(400, "/analyze: drafts are never sent");
    if (text.trim() === "") throw new ApiError(400, "/analyze: blank text");
    return analysis as AnalyzeResponse;
  },
};
