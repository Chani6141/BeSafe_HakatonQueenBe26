import type { ErrorResponse } from "@besafe/shared";

/** Codes from the official error envelope, plus two the client itself can produce. */
export type ApiErrorCode = ErrorResponse["error"]["code"] | "INVALID_RESPONSE" | "NETWORK";

/**
 * The only error type the API client throws. UI code branches on `status` / `code`
 * (for example 401 → wrong password or expired session) and never on message text.
 */
export class ApiError extends Error {
  readonly status: number;
  readonly code: ApiErrorCode;

  constructor(status: number, code: ApiErrorCode, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}
