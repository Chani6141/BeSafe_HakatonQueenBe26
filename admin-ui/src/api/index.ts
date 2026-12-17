export { ApiError, type ApiErrorCode } from "./errors";
export { createApiClient, type ApiClient, type Transport } from "./client";
export { createMockTransport, MOCK_PASSWORD, type MockOptions } from "./mockTransport";
export { MOCK_SCENARIOS, parseScenario, type MockScenario } from "./scenarios";

import { createApiClient } from "./client";
import { createMockTransport, type MockOptions } from "./mockTransport";

/** The T14 client: always the mock. The real HTTP transport arrives in the follow-up task. */
export function createMockApiClient(options?: MockOptions) {
  return createApiClient(createMockTransport(options));
}
export { ApiClientProvider, useApiClient } from "./ApiClientProvider";
