import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { demoWatchlistEntries } from "../api/demoWatchlist";
import { LanguageProvider } from "../i18n/LanguageProvider";
import { AccountDrawer } from "./AccountDrawer";
import { AccountsTable } from "./AccountsTable";
import type { WatchlistEntry } from "./types";

// 0.29 * 100 is 28.999999999999996 in binary floating point: both screens must still say 29%.
const noisy: WatchlistEntry = { ...demoWatchlistEntries[0]!, id: "noisy", username: "noisy_one", confidence: 0.29 };

describe("confidence is shown the same way in the table and the drawer", () => {
  it("table and drawer agree on binary-noise values", () => {
    const { unmount } = render(
      <LanguageProvider initial="en">
        <AccountsTable entries={[noisy]} complete onOpen={() => {}} />
      </LanguageProvider>,
    );
    expect(within(screen.getByRole("table")).getByText("29%")).toBeInTheDocument();
    unmount();
    render(
      <LanguageProvider initial="en">
        <AccountDrawer entry={noisy} returnFocusTo={null} onClose={() => {}} onAction={async () => {}} />
      </LanguageProvider>,
    );
    expect(within(screen.getByRole("dialog")).getByText("29%")).toBeInTheDocument();
  });
});
