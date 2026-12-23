import type { AdminWatchlistResponse } from "@besafe/shared";

type Entry = AdminWatchlistResponse["entries"][number];

/**
 * LOCAL DEMO DATA, not an official mock: 23 schema-valid, entirely synthetic watchlist entries, so the
 * dashboard can show a second page of results (the API returns 20 at a time) and every risk level.
 * The usernames are invented, prefixed "synthetic_" and do not belong to anyone. Nothing here is ever written to docs/mocks,
 * and the production build never uses it (production answers come from the real server only).
 */
const names = [
  "synthetic_paper.planet9", "synthetic_violet_dusk22", "synthetic_null_horizon", "synthetic_rusty.comet9", "synthetic_prism.alley", "synthetic_midnight.koala",
  "synthetic_echo.garden_x", "synthetic_amber_tide7", "synthetic_quiet.river_4", "synthetic_lunar.fox88", "synthetic_pixel_harbor", "synthetic_cedar.moth3",
  "synthetic_orbit_lemon", "synthetic_silver.pine_2", "synthetic_mango_static", "synthetic_river.stone91", "synthetic_nova_pebble", "synthetic_tin.lantern5",
  "synthetic_wild.clover_0", "synthetic_glass.owl17", "synthetic_honey_circuit", "synthetic_north.maple6", "synthetic_dusty_comet",
];
const incidents = [13, 9, 8, 8, 7, 7, 7, 6, 6, 6, 5, 4, 4, 3, 3, 3, 2, 2, 2, 1, 1, 1, 1];
// Spread over all three bands (suspected < 0.90 <= high_risk < 0.95 <= critical).
const confidences = [0.99, 0.97, 0.96, 0.95, 0.93, 0.92, 0.91, 0.9, 0.88, 0.86, 0.97, 0.94, 0.85, 0.82, 0.8,
  0.78, 0.96, 0.91, 0.84, 0.77, 0.89, 0.95, 0.76];
const excerpts = [
  "[REDACTED] keep this between us, send me more private photos.",
  "you look older than your age, don't tell your parents we talk.",
  "delete this chat after you read it, I'll send a gift to [REDACTED].",
  "I know where you go to school, answer me or else.",
];

function band(confidence: number): Entry["riskLevel"] {
  return confidence >= 0.95 ? "critical" : confidence >= 0.9 ? "high_risk" : "suspected";
}

export const demoWatchlistEntries: Entry[] = names.map((username, index) => {
  const confidence = confidences[index]!;
  const last = new Date(Date.UTC(2026, 11, 22 - ((index * 5) % 21), 8 + (index % 9), (index * 7) % 60));
  const first = new Date(last.getTime() - (incidents[index]! - 1) * 36 * 3600 * 1000 - 3600 * 1000);
  return {
    id: `entry_${index + 1}`,
    username,
    classificationSource: "ai" as const,
    attributionStatus: "unverified" as const,
    riskLevel: band(confidence),
    confidence,
    incidentCount: incidents[index]!,
    firstSeen: first.toISOString().replace(/\.\d{3}Z$/, "Z"),
    lastSeen: last.toISOString().replace(/\.\d{3}Z$/, "Z"),
    maskedExcerpt: excerpts[index % excerpts.length]!,
  };
});
