import { ApiError } from "../api";

/** Why a save or a status change failed, in the terms the UI explains. (A 401 is handled before this: it ends the session.) */
export type FailureKind = "generic" | "network" | "notFound" | "rejected";

export function failureKind(error: unknown): FailureKind {
  if (error instanceof ApiError) {
    if (error.code === "NETWORK") return "network";
    if (error.status === 404) return "notFound";
    if (error.status === 400) return "rejected";
  }
  return "generic";
}

export const isSessionExpired = (error: unknown) => error instanceof ApiError && error.status === 401;
