export { ApiError, type ApiErrorCode } from "./errors";
export { createApiClient, type ApiClient, type Transport } from "./client";
export { createFetchTransport, createRealApiClient, type FetchTransportOptions } from "./fetchTransport";
export { createMockTransport, MOCK_PASSWORD, type MockOptions } from "./mockTransport";
export { MOCK_SCENARIOS, parseScenario, type MockScenario } from "./scenarios";

import { createApiClient } from "./client";
import { createMockTransport, type MockOptions } from "./mockTransport";

/** The in-memory client for `npm run dev` and the tests. The production build uses `createRealApiClient`. */
export function createMockApiClient(options?: MockOptions) {
  return createApiClient(createMockTransport(options));
}
export { ApiClientProvider, useApiClient } from "./ApiClientProvider";
