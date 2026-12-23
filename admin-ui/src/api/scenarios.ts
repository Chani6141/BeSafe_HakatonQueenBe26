/**
 * Mock scenarios, selectable with `?scenario=` in the dev server and passed explicitly in tests.
 * Each scenario applies to every admin data request (rules, rule edits, reports, statistics, watchlist):
 *  - default:      the official mocks: the one-rule rules response, its two official report events and the
 *                  one-entry official watchlist response
 *  - demo:         the local eight-rule fixture, a matching set of report events and 23 fictional watchlist
 *                  entries (two pages)
 *  - empty:        valid responses with no rules, no events and zero statistics
 *  - error:        every data request answers with the official 500 body
 *  - unauthorized: every data request answers with the official 401 body (expired session)
 *  - slow:         like default, but with a long delay (to see the loading state)
 *  - saveError:    like demo, but PATCH /admin/rules/{id} answers with the official 500 body, so a
 *                  failed save (and the preserved draft) can be tried by hand
 *  - watchlistDenied: like demo, but the watchlist routes answer 403 (the feature is off on the server, or
 *                  this reviewer has no watchlist grant)
 */
export const MOCK_SCENARIOS = ["default", "demo", "empty", "error", "unauthorized", "slow", "saveError", "watchlistDenied"] as const;
export type MockScenario = (typeof MOCK_SCENARIOS)[number];

export function parseScenario(search: string): MockScenario {
  const value = new URLSearchParams(search).get("scenario");
  return (MOCK_SCENARIOS as readonly string[]).includes(value ?? "")
    ? (value as MockScenario)
    : "default";
}
