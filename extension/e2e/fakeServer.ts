/**
 * A small stand-in for the backend, with the same answers as docs/api-contract.md.
 * Unlike the real server, a test can break it, stop it, and see every request it got.
 */
import { once } from "node:events";
import { readFileSync } from "node:fs";
import http, { type IncomingHttpHeaders, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import type { AnalyzeResponse, EventRequest, ReportRequest, RulesResponse } from "@besafe/shared";
// From the separate files: Node cannot see the names that index.ts passes on with "export *".
import { EventRequestSchema } from "../../packages/shared/src/events";
import {
  AnalyzeRequestSchema,
  AnalyzeResponseSchema,
  WatchlistIncidentRequestSchema,
} from "../../packages/shared/src/moderation";
import { ReportRequestSchema } from "../../packages/shared/src/reports";
import { RulesResponseSchema } from "../../packages/shared/src/rules";

export type Route = "GET /rules" | "POST /events" | "POST /reports" | "POST /analyze" | "POST /watchlist/incidents";

/**
 * What POST /analyze answers (AI mode, T22): a verdict, an error status, or either one late.
 * A verdict is checked against the contract, so a test cannot set one the real server never sends.
 */
export type AnalyzeAnswer =
  | { verdict: AnalyzeResponse; delayMs?: number }
  | { status: 400 | 404 | 429 | 500 | 503; delayMs?: number };

/** `hang`: take the request and do not answer, until the mode changes. */
export type Mode = "ok" | "error" | "hang";

export interface RecordedRequest {
  method: string;
  path: string;
  headers: IncomingHttpHeaders;
  /** The parsed JSON, the raw text if it is not JSON, or undefined if there is no body. */
  body: unknown;
  /** The status we answered with, or null while there is no answer. */
  status: number | null;
}

interface Answer {
  status: number;
  body?: unknown;
  etag?: string;
}

/**
 * The e2e build gets this as VITE_WATCHLIST_TOKEN (build.setup.ts). Like the real server, the fake
 * one answers 401 to an incident without exactly this Bearer header. A fake value, never a grant.
 */
export const WATCHLIST_TOKEN = "e2e_fake_watchlist_token_not_a_real_grant_0";

/** Answered but not recorded. See `Extension.waitForSentRequests`. */
export const MARKER_PATH = "/e2e-marker";

const MOCKS = path.resolve(import.meta.dirname, "../../docs/mocks");

function mock<T>(name: string): T {
  return JSON.parse(readFileSync(path.join(MOCKS, `${name}.json`), "utf8"));
}

export const mockRules = () => mock<RulesResponse>("rules.response");
export const mockEvent = () => mock<EventRequest>("event.request");
export const mockReport = () => mock<ReportRequest>("report.request");
export const mockReportWithoutEvent = () => mock<ReportRequest>("report.without-event.request");
export const mockReportWithUsername = () => mock<ReportRequest>("report.with-username.request");
/** A finding: harassment, medium. */
export const mockAnalysis = () => mock<AnalyzeResponse>("analyze.response");
/** Nothing found. The default answer of POST /analyze. */
export const mockCleanAnalysis = () => mock<AnalyzeResponse>("analyze.safe.response");

/** The mocks have a body only for 400, 404 and 500. Other statuses get the 500 body. */
const error = (status: number): Answer => ({
  status,
  body: mock(`error-${[400, 404, 500].includes(status) ? status : 500}`),
});

/** The check that Express does for `req.fresh`: no-cache always wins and gives a full answer. */
function isFresh(headers: IncomingHttpHeaders, etag: string): boolean {
  if (/(^|,)\s*no-cache\s*(,|$)/.test(headers["cache-control"] ?? "")) return false;
  const tags = (headers["if-none-match"] ?? "").split(",").map((tag) => tag.trim().replace(/^W\//, ""));
  return tags.includes("*") || tags.includes(etag);
}

export class FakeServer {
  /** Every request, in the order it arrived. */
  readonly requests: RecordedRequest[] = [];

  private http: http.Server | null = null;
  private port = 0;
  private rules!: RulesResponse;
  private readonly knownRuleIds = new Set<string>();
  private readonly reports = new Map<string, ReportRequest>();
  private readonly modes = new Map<Route, Mode>();
  private waiting: { route: Route; resume: () => void }[] = [];
  private analyzeAnswer: AnalyzeAnswer = { verdict: mockCleanAnalysis() };
  /** Answers for one text (after masking), before the general answer. */
  private analyzeAnswersByText = new Map<string, AnalyzeAnswer>();

  constructor() {
    this.setRules(mockRules());
  }

  get url(): string {
    return `http://127.0.0.1:${this.port}`;
  }

  /** Without a port: the one from the last start, or any free port the first time. */
  async start(port = this.port): Promise<void> {
    const server = http.createServer((req, res) => {
      // A request that was cut in the middle has nobody to answer.
      this.handle(req, res).catch(() => res.destroy());
    });
    server.listen(port, "127.0.0.1");
    await once(server, "listening");
    this.port = (server.address() as AddressInfo).port;
    this.http = server;
  }

  /** Also cuts open connections, so a request that is waiting for an answer fails. */
  async stop(): Promise<void> {
    const server = this.http;
    if (!server) return;
    this.http = null;
    this.waiting = [];
    const closed = once(server, "close");
    server.close();
    server.closeAllConnections();
    await closed;
  }

  setRules(rules: RulesResponse): void {
    this.rules = RulesResponseSchema.parse(rules);
    // Never forgotten: the contract accepts rules that the client saved and we removed since.
    for (const rule of rules.items) this.knownRuleIds.add(rule.ruleId);
  }

  /** Changes how a route answers. Requests that hang continue with the new mode. */
  setMode(route: Route, mode: Mode): void {
    this.modes.set(route, mode);
    const resumed = this.waiting.filter((request) => request.route === route);
    this.waiting = this.waiting.filter((request) => request.route !== route);
    for (const request of resumed) request.resume();
  }

  /** Sets what POST /analyze answers from now on. */
  setAnalyzeAnswer(answer: AnalyzeAnswer): void {
    if ("verdict" in answer) AnalyzeResponseSchema.parse(answer.verdict);
    this.analyzeAnswer = answer;
  }

  /** Sets what POST /analyze answers for this one text (as it arrives, masked). Other texts keep the general answer. */
  setAnalyzeAnswerFor(text: string, answer: AnalyzeAnswer): void {
    if ("verdict" in answer) AnalyzeResponseSchema.parse(answer.verdict);
    this.analyzeAnswersByText.set(text, answer);
  }

  private analyzeAnswerFor(body: unknown): AnalyzeAnswer {
    const text = (body as { text?: unknown } | undefined)?.text;
    return (typeof text === "string" && this.analyzeAnswersByText.get(text)) || this.analyzeAnswer;
  }

  /** The recorded requests to one route. */
  to(route: Route): RecordedRequest[] {
    return this.requests.filter((request) => `${request.method} ${request.path}` === route);
  }

  private async handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const requestPath = new URL(req.url ?? "/", this.url).pathname;
    if (requestPath === MARKER_PATH) {
      res.writeHead(204).end();
      return;
    }

    const record: RecordedRequest = {
      method: req.method ?? "",
      path: requestPath,
      headers: req.headers,
      body: undefined,
      status: null,
    };
    this.requests.push(record);

    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk);
    const text = Buffer.concat(chunks).toString("utf8");
    if (text) {
      try {
        record.body = JSON.parse(text);
      } catch {
        record.body = text;
      }
    }

    const route = `${record.method} ${record.path}` as Route;
    while (this.modes.get(route) === "hang") {
      await new Promise<void>((resume) => this.waiting.push({ route, resume }));
    }
    const delayMs = route === "POST /analyze" ? (this.analyzeAnswerFor(record.body).delayMs ?? 0) : 0;
    if (delayMs > 0) await new Promise((resolve) => setTimeout(resolve, delayMs));
    const answer = this.modes.get(route) === "error" ? error(500) : this.answer(route, record);

    record.status = answer.status;
    if (answer.etag) res.setHeader("ETag", answer.etag);
    if (answer.body === undefined) {
      res.writeHead(answer.status).end();
    } else {
      res.writeHead(answer.status, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify(answer.body));
    }
  }

  private answer(route: Route, { headers, body }: RecordedRequest): Answer {
    // Express reads only bodies that are declared as JSON.
    const json = /^application\/json\b/.test(headers["content-type"] ?? "") ? body : undefined;

    switch (route) {
      case "GET /rules": {
        const etag = `"${this.rules.rulesVersion}"`;
        return isFresh(headers, etag) ? { status: 304, etag } : { status: 200, etag, body: this.rules };
      }
      case "POST /events": {
        const event = EventRequestSchema.safeParse(json);
        return event.success && this.knowsRules(event.data.matchedRuleIds) ? { status: 204 } : error(400);
      }
      case "POST /reports": {
        const report = ReportRequestSchema.safeParse(json);
        if (!report.success || !this.knowsRules(report.data.matchedRuleIds)) return error(400);
        const { submissionId, eventId } = report.data;
        const first = this.reports.get(submissionId);
        // A retry must be identical to the first try.
        if (first && !isDeepStrictEqual(first, report.data)) return error(400);
        this.reports.set(submissionId, report.data);
        return { status: 200, body: { reported: true, eventId: eventId ?? submissionId } };
      }
      case "POST /analyze": {
        if (!AnalyzeRequestSchema.safeParse(json).success) return error(400);
        const answer = this.analyzeAnswerFor(json);
        return "verdict" in answer ? { status: 200, body: answer.verdict } : error(answer.status);
      }
      case "POST /watchlist/incidents":
        // The real server checks the token first, then the body (backend/src/watchlist.ts).
        if (headers.authorization !== `Bearer ${WATCHLIST_TOKEN}`) return { status: 401 };
        return WatchlistIncidentRequestSchema.safeParse(json).success ? { status: 204 } : error(400);
      default:
        return error(404);
    }
  }

  private knowsRules(ids: string[]): boolean {
    return ids.every((id) => this.knownRuleIds.has(id));
  }
}
