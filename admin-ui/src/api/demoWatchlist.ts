import type { AdminWatchlistResponse, WatchlistRiskLevel } from "@besafe/shared";

export type DemoWatchlistEntry = AdminWatchlistResponse["entries"][number];

/** The server's bands (backend/src/watchlist.ts): >= 0.95 critical, >= 0.90 high risk, else suspected. */
function riskFor(confidence: number): WatchlistRiskLevel {
  return confidence >= 0.95 ? "critical" : confidence >= 0.9 ? "high_risk" : "suspected";
}

// Fictional handles and synthetic, already-masked excerpts. No real account or message.
const seeds: [username: string, confidence: number, incidents: number, first: string, last: string, excerpt: string][] = [
  ["paper.planet9", 0.97, 4, "2026-12-10T08:12:00Z", "2026-12-22T19:40:00Z", "send me a private photo and don't tell anyone, I'll know if you do [masked]"],
  ["violet_dusk22", 0.93, 3, "2026-12-12T15:01:00Z", "2026-12-21T21:05:00Z", "you're mature for your age, let's keep this between us [masked]"],
  ["null_horizon", 0.81, 1, "2026-12-20T11:30:00Z", "2026-12-20T11:30:00Z", "delete this chat after you send it [masked]"],
  ["rusty.comet9", 0.96, 2, "2026-12-14T09:44:00Z", "2026-12-19T22:10:00Z", "שלחי לי תמונה שלך, ואל תספרי לאף אחד [masked]"],
  ["prism.alley", 0.88, 2, "2026-12-08T17:20:00Z", "2026-12-18T07:55:00Z", "nobody has to know, just send it [masked]"],
  ["midnight.koala", 0.91, 1, "2026-12-17T20:02:00Z", "2026-12-17T20:02:00Z", "if you don't send more I'll share what you sent [masked]"],
  ["echo.garden_x", 0.77, 1, "2026-12-16T13:13:00Z", "2026-12-16T13:13:00Z", "come meet me alone, don't tell your parents [masked]"],
  ["lunar_tide.07", 0.99, 5, "2026-12-02T10:00:00Z", "2026-12-22T23:15:00Z", "אני יודע איפה את גרה, תשלחי עוד [masked]"],
  ["quiet.maple", 0.84, 1, "2026-12-15T06:45:00Z", "2026-12-15T06:45:00Z", "you can trust me more than your friends [masked]"],
  ["static_bloom", 0.9, 2, "2026-12-11T12:00:00Z", "2026-12-14T18:30:00Z", "send a picture, I'll delete it right after [masked]"],
  ["orbit.lane", 0.95, 3, "2026-12-05T16:40:00Z", "2026-12-21T09:20:00Z", "our secret, ok? nobody else [masked]"],
  ["cedar_fox12", 0.79, 1, "2026-12-19T14:25:00Z", "2026-12-19T14:25:00Z", "how old are you really? send proof [masked]"],
  ["neon.harbor", 0.86, 2, "2026-12-09T19:10:00Z", "2026-12-13T08:05:00Z", "תמחקי את השיחה אחרי שאת שולחת [masked]"],
  ["willow.byte", 0.92, 1, "2026-12-18T22:48:00Z", "2026-12-18T22:48:00Z", "if you tell anyone you'll regret it [masked]"],
  ["amber_drift", 0.76, 1, "2026-12-07T11:11:00Z", "2026-12-07T11:11:00Z", "you look older in your photos, send another [masked]"],
  ["sky.lantern5", 0.98, 4, "2026-12-03T07:30:00Z", "2026-12-22T12:00:00Z", "I'll post it unless you send more [masked]"],
  ["pebble.road", 0.83, 1, "2026-12-21T17:35:00Z", "2026-12-21T17:35:00Z", "let's move to another app, it's more private [masked]"],
  ["frost_vale", 0.89, 2, "2026-12-06T09:00:00Z", "2026-12-12T21:45:00Z", "don't tell your mom we talk [masked]"],
  ["copper.wave", 0.94, 2, "2026-12-13T13:50:00Z", "2026-12-20T10:10:00Z", "בואי ניפגש לבד, רק את ואני [masked]"],
  ["ivory_pine", 0.8, 1, "2026-12-22T08:08:00Z", "2026-12-22T08:08:00Z", "send it now or I stop talking to you [masked]"],
  ["dusty.signal", 0.87, 1, "2026-12-04T15:15:00Z", "2026-12-04T15:15:00Z", "you're special, the others wouldn't understand [masked]"],
  ["marble.kite", 0.96, 3, "2026-12-01T18:00:00Z", "2026-12-17T16:30:00Z", "I have your photos, do what I say [masked]"],
  ["hollow.reed", 0.78, 1, "2026-12-20T20:20:00Z", "2026-12-20T20:20:00Z", "keep this secret and I'll send you a gift [masked]"],
];

/**
 * 23 fictional watchlist entries for the `demo` mock scenario: more than one page of 20, every risk band,
 * Hebrew and English excerpts. Ids sort in list order, like the server's cursor (it orders by entry id).
 */
export const demoWatchlist: DemoWatchlistEntry[] = seeds.map(([username, confidence, incidentCount, firstSeen, lastSeen, maskedExcerpt], index) => ({
  id: `wl_${String(index + 1).padStart(2, "0")}`,
  username,
  classificationSource: "ai",
  attributionStatus: "unverified",
  riskLevel: riskFor(confidence),
  confidence,
  incidentCount,
  firstSeen,
  lastSeen,
  maskedExcerpt,
}));
