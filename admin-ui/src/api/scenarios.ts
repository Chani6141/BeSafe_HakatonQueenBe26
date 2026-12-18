/**
 * Mock scenarios, selectable with `?scenario=` in the dev server and passed explicitly in tests.
 *  - default:      the official rules mock (one rule), as the shipped docs/mocks file
 *  - demo:         the local eight-rule fixture that matches the design
 *  - empty:        a valid response with no rules
 *  - error:        GET /admin/rules answers with the official 500 body
 *  - unauthorized: GET /admin/rules answers with the official 401 body (expired session)
 *  - slow:         like default, but with a long delay (to see the loading state)
 */
export const MOCK_SCENARIOS = ["default", "demo", "empty", "error", "unauthorized", "slow"] as const;
export type MockScenario = (typeof MOCK_SCENARIOS)[number];

export function parseScenario(search: string): MockScenario {
  const value = new URLSearchParams(search).get("scenario");
  return (MOCK_SCENARIOS as readonly string[]).includes(value ?? "")
    ? (value as MockScenario)
    : "default";
}
