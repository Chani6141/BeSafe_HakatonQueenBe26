import { createApiClient, type Transport, type TransportRequest, type TransportResponse } from "./client";

export type FetchTransportOptions = {
  /** Prefix for every path. Empty (the default) means "the origin that served this page". */
  baseUrl?: string;
  /** Injected in tests. Defaults to the browser's `fetch`, read at call time. */
  fetch?: typeof fetch;
  /**
   * How long one request may take before it counts as "the server could not be reached".
   * Long on purpose: a free hosting instance can need about a minute to wake up.
   */
  timeoutMs?: number;
};

const DEFAULT_TIMEOUT_MS = 90_000;

/** "/admin/reports" + {limit: "5"} -> "/admin/reports?limit=5". Values are already text. */
function toUrl(baseUrl: string, { path, query }: TransportRequest): string {
  const search = new URLSearchParams(query).toString();
  return `${baseUrl}${path}${search === "" ? "" : `?${search}`}`;
}

/**
 * The real network behind the `Transport` seam: it speaks to the Admin API on the SAME origin as
 * the page (relative URLs), so the browser sends the HttpOnly session cookie by itself and no
 * CORS setup is needed. This code never reads, stores or sets a cookie or a password.
 *
 * It only moves bytes: it returns the status and the parsed JSON body (or no body). Checking the
 * body against the official schemas, and turning statuses into errors, is `createApiClient`'s job.
 * A network failure or a timeout throws; the client reports it as `NETWORK`.
 */
export function createFetchTransport(options: FetchTransportOptions = {}): Transport {
  const { baseUrl = "", timeoutMs = DEFAULT_TIMEOUT_MS } = options;

  return async (request: TransportRequest): Promise<TransportResponse> => {
    const send = options.fetch ?? fetch;
    const headers: Record<string, string> = { Accept: "application/json" };
    const init: RequestInit = {
      method: request.method,
      headers,
      // Send the session cookie to this origin only, never to another site.
      credentials: "same-origin",
      // A redirect would mean the request did not reach the API (for example a login page).
      redirect: "error",
    };
    if (request.body !== undefined) {
      headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(request.body);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await send(toUrl(baseUrl, request), { ...init, signal: controller.signal });
      // 204 (sign-in, sign-out) has no body. Anything unreadable is treated as "no body", and the
      // client then reports an invalid response instead of trusting it.
      if (response.status === 204) return { status: 204 };
      const text = await response.text();
      if (text === "") return { status: response.status };
      try {
        return { status: response.status, body: JSON.parse(text) as unknown };
      } catch {
        return { status: response.status };
      }
    } finally {
      clearTimeout(timer);
    }
  };
}

/** The production client: the Admin API client over the real same-origin transport. */
export function createRealApiClient(options?: FetchTransportOptions) {
  return createApiClient(createFetchTransport(options));
}
