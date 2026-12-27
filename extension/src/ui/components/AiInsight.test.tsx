import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { fixtureFor, type FixtureId } from "../../../playground/fixtures";
import type { AiOutcome } from "../../messages";
import { toBadgeViewModel } from "../contract/adapters";
import type { Language } from "../contract/types";
import { getMessages } from "../i18n/messages";
import { renderBadge, type BadgeHandle } from "../renderBadge";
import { WarnlyBadge } from "./WarnlyBadge";

const analysis = (detection: boolean) => ({
  detection: detection
    ? { category: "harassment", severity: "medium", explanation: "AI says: isolation.", matchedRuleIds: [] }
    : null,
  guidance: detection ? { whatToDo: "Save a screenshot.", resourceIds: ["eran"] } : null,
  suggestedResponse: "DRAFT TEXT",
  severeSexualOffense: false,
  confidence: 0.9,
});
const ok = (detection = true) => ({ status: "ok", analysis: analysis(detection) }) as unknown as AiOutcome;

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((a, b) => {
    resolve = a;
    reject = b;
  });
  return { promise, resolve, reject };
}

async function open(onAnalyze?: () => Promise<AiOutcome>, id: FixtureId = "medium", language: Language = "en") {
  const view = toBadgeViewModel(fixtureFor(id, language))!;
  const utils = render(<WarnlyBadge view={view} onReport={async () => {}} onAnalyze={onAnalyze} />);
  await userEvent.click(screen.getAllByRole("button")[0]);
  return utils;
}
const region = (language: Language = "en") =>
  screen.queryByRole("region", { name: getMessages(language).ai.regionLabel });

describe.each(["en", "he"] as const)("Warnly AI block (%s)", (language) => {
  const t = getMessages(language).ai;

  it("success: shows explanation and whatToDo, no contacts or drafts", async () => {
    const onAnalyze = vi.fn(async () => ok());
    await open(onAnalyze, "medium", language);
    expect(await screen.findByText("AI says: isolation.")).toBeInTheDocument();
    expect(screen.getByText("Save a screenshot.")).toBeInTheDocument();
    expect(screen.getByText(t.subtitle)).toBeInTheDocument();
    expect(screen.queryByText("DRAFT TEXT")).toBeNull();
    expect(screen.queryByText(/eran/i)).toBeNull();
    expect(onAnalyze).toHaveBeenCalledTimes(1);
  });

  it("shows a shared rule explanation once and keeps the guidance", async () => {
    const explanation = toBadgeViewModel(fixtureFor("medium", language))!.primaryExplanation;
    const outcome = ok();
    if (outcome.status !== "ok" || !outcome.analysis.detection) throw Error("Missing test detection");
    outcome.analysis.detection.explanation = explanation;
    await open(async () => outcome, "medium", language);
    await screen.findByText("Save a screenshot.");
    expect(screen.getAllByText(explanation)).toHaveLength(1);
  });

  it("shows the Warnly AI mascot (embedded image) instead of a generic icon", async () => {
    await open(vi.fn(async () => ok()), "medium", language);
    await screen.findByText("AI says: isolation.");
    const img = region(language)?.querySelector(".ai__mascot");
    expect(img).toBeTruthy();
    expect((img as HTMLImageElement).getAttribute("src")).toMatch(/^data:image\/png;base64,|AgentAI_Icon/);
    expect(img?.getAttribute("alt")).toBe("");
  });

  it("loading: busy region with a polite status", async () => {
    await open(() => new Promise<AiOutcome>(() => {}), "medium", language);
    expect(region(language)).toHaveAttribute("aria-busy", "true");
    expect(within(screen.getByRole("status")).getByText(t.checking)).toBeInTheDocument();
  });

  it("unavailable then retry: loads again and shows the result", async () => {
    const onAnalyze = vi
      .fn<() => Promise<AiOutcome>>()
      .mockResolvedValueOnce({ status: "unavailable" })
      .mockResolvedValueOnce(ok());
    await open(onAnalyze, "medium", language);
    expect(await screen.findByText(t.unavailable)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: t.tryAgain }));
    expect(await screen.findByText("AI says: isolation.")).toBeInTheDocument();
    expect(onAnalyze).toHaveBeenCalledTimes(2);
  });

  it("a rejection is unavailable", async () => {
    await open(() => Promise.reject(new Error("x")), "medium", language);
    expect(await screen.findByText(t.unavailable)).toBeInTheDocument();
  });
});

describe("Warnly AI block rules", () => {
  it("off: nothing rendered", async () => {
    const onAnalyze = vi.fn(async () => ({ status: "off" }) as AiOutcome);
    await open(onAnalyze);
    await waitFor(() => expect(onAnalyze).toHaveBeenCalled());
    await waitFor(() => expect(region()).toBeNull());
  });

  it("clean result (no detection): nothing rendered", async () => {
    await open(async () => ok(false));
    await waitFor(() => expect(region()).toBeNull());
    expect(screen.queryByText("Warnly AI")).toBeNull();
  });

  it("no handler: no block", async () => {
    await open(undefined);
    expect(region()).toBeNull();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("an answer arriving after the popover closed is ignored", async () => {
    const d = deferred<AiOutcome>();
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    await open(() => d.promise);
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    await act(async () => d.resolve(ok()));
    expect(screen.queryByText("AI says: isolation.")).toBeNull();
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
  });

  it("an older answer does not overwrite a newer attempt", async () => {
    const first = deferred<AiOutcome>();
    const second = deferred<AiOutcome>();
    const onAnalyze = vi.fn<() => Promise<AiOutcome>>().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    await open(onAnalyze);
    expect(onAnalyze).toHaveBeenCalledTimes(1);
    await act(async () => first.resolve({ status: "unavailable" }));
    await userEvent.click(await screen.findByRole("button", { name: "Try again" }));
    await act(async () => second.resolve(ok()));
    expect(await screen.findByText("AI says: isolation.")).toBeInTheDocument();
  });

  it("support variant never asks and shows no block", async () => {
    const onAnalyze = vi.fn(async () => ok());
    await open(onAnalyze, "selfHarm");
    expect(onAnalyze).not.toHaveBeenCalled();
    expect(region()).toBeNull();
  });

  it("he renders through renderBadge (shadow DOM) fully RTL, with the AI css loaded", async () => {
    const row = document.createElement("div");
    document.body.append(row);
    let handle!: BadgeHandle;
    act(() => {
      handle = renderBadge(row, fixtureFor("medium", "he"), { onReport: async () => {}, onAnalyze: async () => ok() });
    });
    const shadow = row.querySelector("warnly-ui")!.shadowRoot!;
    await userEvent.click(shadow.querySelector("button")!);
    await waitFor(() => expect(shadow.querySelector(".ai__text")).not.toBeNull());
    expect(shadow.querySelector(".ai")!.closest("[dir]")).toHaveAttribute("dir", "rtl");
    expect(shadow.textContent).toContain(getMessages("he").ai.subtitle);
    await act(async () => handle.unmount());
    row.remove();
  });
});

describe.each(["en", "he"] as const)("Warnly AI self_harm answer (%s)", (language) => {
  const text = getMessages(language).support;
  const selfHarm = () =>
    ({
      status: "ok",
      analysis: {
        detection: {
          category: "self_harm",
          severity: "high",
          explanation: "MODEL SELF HARM PROSE call 0500000000",
          matchedRuleIds: [],
        },
        guidance: { whatToDo: "MODEL TODO call 0500000000", resourceIds: ["eran", "sahar"] },
        suggestedResponse: "MODEL DRAFT",
        severeSexualOffense: false,
        confidence: 0.95,
      },
    }) as unknown as AiOutcome;

  it("switches to the local support card (ERAN and SAHAR from the local catalog), no model text", async () => {
    await open(vi.fn(async () => selfHarm()), "medium", language); // local rules: not self_harm
    const eran = await screen.findByRole("link", { name: new RegExp(text.eran.description) });
    expect(eran).toHaveAttribute("href", "tel:1201");
    const sahar = screen.getByRole("link", { name: new RegExp(text.sahar.description) });
    expect(sahar).toHaveAttribute("href", "https://sahar.org.il/help/");
    expect(screen.getByRole("dialog", { name: text.dialogLabel })).toBeInTheDocument();
    expect(region(language)).toBeNull();
    expect(screen.queryByText(/MODEL/)).toBeNull();
    expect(screen.queryByText(/0500000000/)).toBeNull();
    expect(screen.queryByText("MODEL DRAFT")).toBeNull();
    expect(screen.queryByText(text.close)).toBeNull();
    expect(screen.getByRole("button", { name: text.close })).toBeInTheDocument();
  });

  it("keeps focus inside the dialog after the switch", async () => {
    await open(vi.fn(async () => selfHarm()), "medium", language);
    const dialog = await screen.findByRole("dialog", { name: text.dialogLabel });
    expect(dialog.contains(document.activeElement)).toBe(true);
  });

  it("a non-self_harm answer keeps the normal explanation", async () => {
    await open(vi.fn(async () => ok()), "medium", language);
    expect(await screen.findByText("AI says: isolation.")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: new RegExp(text.eran.description) })).toBeNull();
  });
});
