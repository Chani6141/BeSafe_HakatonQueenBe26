import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../api";
import { LanguageProvider } from "../i18n/LanguageProvider";
import type { Language } from "../i18n/messages";
import { AccountDrawer } from "./AccountDrawer";
import type { DrawerProps, WatchlistEntry } from "./types";

const entry: WatchlistEntry = {
  id: "wl_demo_1",
  username: "demo_user.one",
  classificationSource: "ai",
  attributionStatus: "unverified",
  riskLevel: "high_risk",
  confidence: 0.949,
  incidentCount: 4,
  firstSeen: "2026-12-10T08:00:00.000Z",
  lastSeen: "2026-12-19T14:30:00.000Z",
  maskedExcerpt: "<b>bold</b> <a href=\"https://x.test\">link</a> [masked]",
} as WatchlistEntry;

function setup(props: Partial<DrawerProps> = {}, language: Language = "en") {
  const trigger = document.createElement("button");
  trigger.textContent = "row";
  document.body.appendChild(trigger);
  trigger.focus();
  const onClose = vi.fn();
  const onAction = props.onAction ?? vi.fn(() => Promise.resolve());
  const utils = render(
    <LanguageProvider initial={language}>
      <AccountDrawer entry={entry} returnFocusTo={trigger} onClose={onClose} onAction={onAction} {...props} />
    </LanguageProvider>,
  );
  return { trigger, onClose, onAction: onAction as ReturnType<typeof vi.fn>, user: userEvent.setup(), ...utils };
}

const deferred = () => {
  let resolve!: () => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

afterEach(() => {
  document.querySelectorAll("body > button, body > h1").forEach((n) => n.remove());
});

describe("AccountDrawer details", () => {
  it("renders the entry details with a ltr username, floored confidence and unverified attribution", () => {
    setup();
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveAttribute("aria-modal", "true");
    const heading = screen.getByRole("heading", { name: "@demo_user.one" });
    expect(heading).toHaveAttribute("dir", "ltr");
    expect(dialog).toHaveAttribute("aria-labelledby", heading.id);
    expect(screen.getByText("94%")).toBeInTheDocument();
    expect(screen.getByText("High risk", { exact: false })).toBeInTheDocument();
    expect(screen.getByText("Unverified")).toBeInTheDocument();
    expect(screen.getByText(/describes the content only/)).toBeInTheDocument();
    expect(screen.getByText("4")).toBeInTheDocument();
    expect(screen.getAllByText(/2026|19|10/).length).toBeGreaterThan(0);
  });

  it("shows the excerpt as plain text and has no links", () => {
    setup();
    expect(screen.getByText(/<b>bold<\/b>/)).toBeInTheDocument();
    expect(screen.getByRole("dialog").querySelectorAll("a, b")).toHaveLength(0);
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("renders Hebrew copy", () => {
    setup({}, "he");
    expect(screen.getByText("פרטי חשבון")).toBeInTheDocument();
    expect(screen.getByText("לא מאומת")).toBeInTheDocument();
  });
});

describe("AccountDrawer focus and dismissal", () => {
  it("moves focus into the drawer and traps Tab / Shift+Tab", async () => {
    const { user } = setup();
    const dialog = screen.getByRole("dialog");
    expect(dialog).toContainElement(document.activeElement as HTMLElement);
    for (let i = 0; i < 8; i++) {
      await user.tab();
      expect(dialog).toContainElement(document.activeElement as HTMLElement);
    }
    for (let i = 0; i < 8; i++) {
      await user.tab({ shift: true });
      expect(dialog).toContainElement(document.activeElement as HTMLElement);
    }
  });

  it("closes on Escape and on backdrop click", async () => {
    const { user, onClose } = setup();
    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(1);
    await user.click(screen.getByTestId("drawer-backdrop"));
    expect(onClose).toHaveBeenCalledTimes(2);
    await user.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it("returns focus to the trigger, or to the h1 when it is gone", () => {
    const first = setup();
    first.unmount();
    expect(document.activeElement).toBe(first.trigger);

    const h1 = document.createElement("h1");
    h1.textContent = "Page";
    document.body.appendChild(h1);
    const second = setup();
    second.trigger.remove();
    second.unmount();
    expect(document.activeElement).toBe(h1);
  });
});

describe("AccountDrawer actions", () => {
  it("dismiss: asks for confirmation, then sends one dismiss", async () => {
    const { user, onAction } = setup();
    await user.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(onAction).not.toHaveBeenCalled();
    const group = screen.getByRole("group", { name: "Dismiss @demo_user.one?" });
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();
    await user.click(within(group).getByRole("button", { name: "Dismiss flag" }));
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(onAction).toHaveBeenCalledWith("dismiss");
  });

  it("remove: confirms then sends remove", async () => {
    const { user, onAction } = setup();
    await user.click(screen.getByRole("button", { name: "Remove" }));
    await user.click(screen.getByRole("button", { name: "Remove entry" }));
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(onAction).toHaveBeenCalledWith("remove");
  });

  it("cancel hides the confirmation and returns focus to the opening button", async () => {
    const { user, onAction } = setup();
    const opener = screen.getByRole("button", { name: "Remove" });
    await user.click(opener);
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("group")).toBeNull();
    expect(opener).toHaveFocus();
    expect(onAction).not.toHaveBeenCalled();
  });

  it("pending: disables controls, ignores Escape and extra clicks", async () => {
    const d = deferred();
    const onAction = vi.fn(() => d.promise);
    const { user, onClose } = setup({ onAction });
    await user.click(screen.getByRole("button", { name: "Dismiss" }));
    const confirm = screen.getByRole("button", { name: "Dismiss flag" });
    await user.click(confirm);
    await user.click(confirm);
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Working…" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Remove" })).toBeDisabled();
    expect(screen.getByRole("dialog")).toHaveAttribute("aria-busy", "true");
    await user.keyboard("{Escape}");
    await user.click(screen.getByTestId("drawer-backdrop"));
    expect(onClose).not.toHaveBeenCalled();
    d.resolve();
    await waitFor(() => expect(screen.getByRole("button", { name: "Remove" })).toBeEnabled());
  });

  it.each([
    [new ApiError(404, "NOT_FOUND" as never, "x"), /no longer exists/],
    [new ApiError(0, "NETWORK", "x"), /Can't reach the server/],
    [new ApiError(500, "INTERNAL" as never, "x"), /could not be completed/],
  ])("failure %# keeps the drawer open, re-enables and allows retry", async (error, message) => {
    const onAction = vi.fn().mockRejectedValueOnce(error).mockResolvedValueOnce(undefined);
    const { user, onClose } = setup({ onAction });
    await user.click(screen.getByRole("button", { name: "Dismiss" }));
    await user.click(screen.getByRole("button", { name: "Dismiss flag" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Remove" })).toBeEnabled();
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(onAction).toHaveBeenCalledTimes(2);
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  });

  it("does not update state after unmount", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const d = deferred();
    const { user, unmount } = setup({ onAction: () => d.promise });
    await user.click(screen.getByRole("button", { name: "Remove" }));
    await user.click(screen.getByRole("button", { name: "Remove entry" }));
    unmount();
    d.reject(new ApiError(500, "INTERNAL" as never, "x"));
    await new Promise((r) => setTimeout(r, 0));
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});
