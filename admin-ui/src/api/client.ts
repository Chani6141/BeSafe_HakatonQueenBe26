import {
  AdminRulesResponseSchema,
  ErrorResponseSchema,
  type AdminLoginRequest,
  type AdminRulesResponse,
} from "@besafe/shared";
import { ApiError } from "./errors";

/** What the UI needs from the backend in T14. Reports, stats and rule edits come later. */
export interface ApiClient {
  /** POST /admin/session. Resolves on success; throws ApiError (401 = wrong password). */
  login(password: string): Promise<void>;
  /** DELETE /admin/session. Ends the server session; throws ApiError (401 = no session). */
  logout(): Promise<void>;
  /** GET /admin/rules. Resolves with a response validated against the official schema. */
  listRules(): Promise<AdminRulesResponse>;
}

export type TransportRequest = {
  method: "GET" | "POST" | "DELETE";
  path: string;
  body?: unknown;
};

/** An HTTP-shaped answer. `body` is untrusted until the client has validated it. */
export type TransportResponse = { status: number; body?: unknown };

/**
 * The seam between the client and "the network". Today the only implementation is the mock
 * (mockTransport.ts); the real fetch-based one belongs to the follow-up task and plugs in here.
 */
export type Transport = (request: TransportRequest) => Promise<TransportResponse>;

function toApiError(response: TransportResponse): ApiError {
  const parsed = ErrorResponseSchema.safeParse(response.body);
  if (parsed.success) {
    const { code, message } = parsed.data.error;
    return new ApiError(response.status, code, message);
  }
  return new ApiError(response.status, "INVALID_RESPONSE", "Unexpected error response.");
}

async function send(transport: Transport, request: TransportRequest): Promise<TransportResponse> {
  try {
    return await transport(request);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(0, "NETWORK", "The server could not be reached.");
  }
}

export function createApiClient(transport: Transport): ApiClient {
  return {
    async login(password) {
      const body: AdminLoginRequest = { password };
      const response = await send(transport, { method: "POST", path: "/admin/session", body });
      if (response.status !== 204) throw toApiError(response);
    },

    async logout() {
      const response = await send(transport, { method: "DELETE", path: "/admin/session" });
      if (response.status !== 204) throw toApiError(response);
    },

    async listRules() {
      const response = await send(transport, { method: "GET", path: "/admin/rules" });
      if (response.status !== 200) throw toApiError(response);
      const parsed = AdminRulesResponseSchema.safeParse(response.body);
      if (!parsed.success) {
        throw new ApiError(response.status, "INVALID_RESPONSE", "The rules response is invalid.");
      }
      return parsed.data;
    },
  };
}
