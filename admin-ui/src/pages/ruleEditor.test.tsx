import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { compileRules, matchText } from "@besafe/rule-engine";
import { ApiError, createMockApiClient, type ApiClient, type MockScenario } from "../api";
import { demoRules } from "../api/demoRules";
import { renderApp } from "../test/renderApp";
import { signInThroughUi } from "../test/signIn";

type Lang = "en" | "he";

/** Signs in on the demo data and opens a rule's editor from the list, like a person would. */
async function openEditor(ruleId = "rule_01", options: { language?: Lang; scenario?: MockScenario; client?: ApiClient } = {}) {
  const { language = "en", scenario = "demo", client } = options;
  const user = userEvent.setup();
  const view = renderApp({ language, client, mock: client ? undefined : { scenario } });
  await signInThroughUi(user, language);
  await user.click(await screen.findByRole("link", { name: language === "en" ? `Edit ${ruleId}` : `עריכת ${ruleId}` }));
  await screen.findByRole("heading", { level: 1, name: language === "en" ? "Edit rule" : "עריכת כלל" });
  return { user, ...view };
}

const textbox = (name: string) => screen.getByRole("textbox", { name });

describe("rule editor: loading the rule into a draft", () => {
  it("shows every editable field of the selected rule", async () => {
    await openEditor("rule_01");
    expect(await screen.findByRole("textbox", { name: "Hebrew" })).toHaveValue("התגובה כוללת עלבון אישי.");
    expect(screen.getByRole("combobox", { name: "Category" })).toHaveValue("harassment");
    expect(screen.getByRole("radio", { name: "Medium" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Low" })).not.toBeChecked();
    expect(screen.getByRole("switch", { name: "Rule status" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByText("rule_01")).toBeInTheDocument();
    expect(screen.getByText("מטומטם").closest("li")).toHaveAttribute("lang", "he");
    expect(screen.getByText("loser").closest("li")).toHaveAttribute("lang", "en");
    expect(screen.getByRole("textbox", { name: "English" })).toBeInTheDocument();
    expect(textbox("Hebrew rewrite 1")).toHaveValue("אני לא מסכימה עם מה שכתבת.");
    expect(textbox("English rewrite 1")).toHaveValue("I disagree with what you wrote.");
    expect(screen.queryByText(/ADM-2|BE-8|D4/)).not.toBeInTheDocument();
  });

  it("offers all eight categories", async () => {
    await openEditor();
    expect(within(screen.getByRole("combobox", { name: "Category" })).getAllByRole("option")).toHaveLength(8);
  });

  it("starts from an off rule with the switch off", async () => {
    await openEditor("rule_08");
    expect(screen.getByRole("switch", { name: "Rule status" })).toHaveAttribute("aria-checked", "false");
  });

  it("has no create or delete controls", async () => {
    await openEditor();
    expect(screen.queryByRole("button", { name: /new rule|delete|create/i })).not.toBeInTheDocument();
  });
});

describe("rule editor: editing the draft", () => {
  it("changes category, severity and active in the draft only", async () => {
    const { user } = await openEditor();
    await user.selectOptions(screen.getByRole("combobox", { name: "Category" }), "scam");
    await user.click(screen.getByRole("radio", { name: "High" }));
    await user.click(screen.getByRole("switch", { name: "Rule status" }));
    expect(screen.getByRole("combobox", { name: "Category" })).toHaveValue("scam");
    expect(screen.getByRole("radio", { name: "High" })).toBeChecked();
    expect(screen.getByRole("switch", { name: "Rule status" })).toHaveAttribute("aria-checked", "false");
  });

  it("adds keywords with the Add button and with Enter, and removes them", async () => {
    const { user } = await openEditor();
    await user.type(textbox("Add an English keyword"), "jerk");
    await user.click(screen.getAllByRole("button", { name: "Add" })[1]!);
    expect(screen.getByText("jerk")).toBeInTheDocument();
    expect(textbox("Add an English keyword")).toHaveValue("");

    await user.type(textbox("Add a Hebrew keyword"), "טיפש{Enter}");
    expect(screen.getByText("טיפש")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Remove loser" }));
    expect(screen.queryByText("loser")).not.toBeInTheDocument();
  });

  it("refuses an empty or repeated keyword with a visible message and keeps what was typed", async () => {
    const { user } = await openEditor();
    await user.click(screen.getAllByRole("button", { name: "Add" })[1]!);
    expect(screen.getByText("Type a keyword first.")).toBeInTheDocument();
    await user.type(textbox("Add an English keyword"), "loser{Enter}");
    expect(screen.getByText("This keyword is already in the list.")).toBeInTheDocument();
    expect(textbox("Add an English keyword")).toHaveValue("loser");
    expect(screen.getAllByText("loser")).toHaveLength(1);
  });

  it("shows a required error when the last keyword of a language is removed, then clears it", async () => {
    const { user } = await openEditor();
    await user.click(screen.getByRole("button", { name: "Remove loser" }));
    await user.click(screen.getByRole("button", { name: "Remove idiot" }));
    expect(screen.getAllByText("Required: add at least one English keyword.").length).toBeGreaterThan(0);
    expect(screen.getByText("Fix 1 problem before saving")).toBeInTheDocument();
    await user.type(textbox("Add an English keyword"), "jerk{Enter}");
    expect(screen.queryByText(/Fix \d+ problem/)).not.toBeInTheDocument();
  });

  it("requires both reasons and counts characters", async () => {
    const { user } = await openEditor();
    expect(screen.getAllByText("32 / 500")).toHaveLength(2);
    await user.clear(screen.getByRole("textbox", { name: "English" }));
    expect(screen.getAllByText("Required: the English reason is missing.").length).toBeGreaterThan(0);
    expect(screen.getByText("0 / 500")).toBeInTheDocument();
  });

  it("flags a reason over 500 characters instead of cutting it", async () => {
    const { user } = await openEditor();
    const field = screen.getByRole("textbox", { name: "English" });
    await user.clear(field);
    await user.click(field);
    await user.paste("x".repeat(501));
    expect((field as HTMLTextAreaElement).value).toHaveLength(501);
    expect(screen.getAllByText("The English reason is longer than 500 characters.").length).toBeGreaterThan(0);
  });

  it("adds, edits and removes rewrites, up to five per language", async () => {
    const { user } = await openEditor();
    const addEnglish = screen.getAllByRole("button", { name: "Add rewrite" })[1]!;
    await user.click(addEnglish);
    expect(screen.getByText("English rewrite 2 is empty. Fill it in or remove it.")).toBeInTheDocument();
    await user.type(textbox("English rewrite 2"), "Let us talk later.");
    expect(screen.queryByText(/Fix \d+ problem/)).not.toBeInTheDocument();
    for (let n = 3; n <= 5; n += 1) {
      await user.click(addEnglish);
      await user.type(textbox(`English rewrite ${n}`), `r${n}`);
    }
    expect(addEnglish).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Remove English rewrite 2" }));
    expect(screen.queryByRole("textbox", { name: "English rewrite 5" })).not.toBeInTheDocument();
    expect(addEnglish).toBeEnabled();
  });
});

describe("rule editor: self-harm restriction", () => {
  it("locks adding rewrites on a self-harm rule", async () => {
    await openEditor("rule_07");
    for (const button of screen.getAllByRole("button", { name: "Add rewrite" })) expect(button).toBeDisabled();
    expect(screen.getByText(/Self-harm rules have no rewrites/)).toBeInTheDocument();
    expect(screen.queryByText(/Fix \d+ problem/)).not.toBeInTheDocument();
  });

  it("keeps the user's rewrites when the category becomes self-harm, explains, and blocks adding", async () => {
    const { user } = await openEditor("rule_01");
    await user.selectOptions(screen.getByRole("combobox", { name: "Category" }), "self_harm");
    expect(textbox("Hebrew rewrite 1")).toHaveValue("אני לא מסכימה עם מה שכתבת.");
    expect(textbox("English rewrite 1")).toHaveValue("I disagree with what you wrote.");
    expect(screen.getAllByText("Self-harm rules cannot have rewrites. Remove them or choose another category.").length).toBeGreaterThan(0);
    for (const button of screen.getAllByRole("button", { name: "Add rewrite" })) expect(button).toBeDisabled();
  });

  it("is resolved by removing the rewrites or by choosing another category", async () => {
    const { user } = await openEditor("rule_01");
    await user.selectOptions(screen.getByRole("combobox", { name: "Category" }), "self_harm");
    await user.click(screen.getByRole("button", { name: "Remove Hebrew rewrite 1" }));
    await user.click(screen.getByRole("button", { name: "Remove English rewrite 1" }));
    expect(screen.queryByText(/Fix \d+ problem/)).not.toBeInTheDocument();

    await user.selectOptions(screen.getByRole("combobox", { name: "Category" }), "scam");
    expect(screen.getAllByRole("button", { name: "Add rewrite" })[0]).toBeEnabled();
  });
});

describe("rule editor: draft stays separate from the saved rule", () => {
  it("does not change the rule when editing, cancelling or going back", async () => {
    const { user, api } = await openEditor("rule_01");
    await user.type(textbox("Add an English keyword"), "jerk{Enter}");
    await user.click(screen.getByRole("switch", { name: "Rule status" }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Rules" })).toBeInTheDocument();
    expect(screen.queryByText(/jerk/)).not.toBeInTheDocument();
    const stored = (await api.listRules()).items.find((rule) => rule.ruleId === "rule_01");
    expect(stored).toEqual(demoRules[0]);

    await user.click(screen.getByRole("link", { name: "Edit rule_01" }));
    expect(await screen.findByText("loser")).toBeInTheDocument();
    expect(screen.queryByText("jerk")).not.toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "Rule status" })).toHaveAttribute("aria-checked", "true");
  });

  it("goes back to the list with the Back link", async () => {
    const { user } = await openEditor();
    await user.click(screen.getByRole("link", { name: "Back to rules" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Rules" })).toBeInTheDocument();
  });
});

describe("rule editor: layout", () => {
  it("lists the sections in one column in the design's order, ending with Test box and Save", async () => {
    await openEditor();
    const headings = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
    expect(headings).toEqual(["Rule details", "Keywords", "Writer explanation (message drafts)", "Reader explanation (posts, comments and messages)", "Rewrites (outgoing DMs only, up to 5)", "Test box"]);
    const testBox = screen.getByRole("heading", { name: "Test box" });
    const save = screen.getByRole("button", { name: "Save" });
    expect(testBox.compareDocumentPosition(save) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe("rule editor: local Test box", () => {
  const sample = () => textbox("Sample sentence");
  const run = async (user: ReturnType<typeof userEvent.setup>, text: string) => {
    await user.clear(sample());
    await user.type(sample(), text);
    await user.click(screen.getByRole("button", { name: "Test" }));
  };
  const result = () => within(screen.getByRole("heading", { name: "Test box" }).closest("section")!);

  it("is enabled and shows nothing before the first test", async () => {
    await openEditor();
    expect(sample()).toBeEnabled();
    expect(screen.getByRole("button", { name: "Test" })).toBeEnabled();
    expect(screen.queryByText("Match")).not.toBeInTheDocument();
    expect(screen.queryByText("No match")).not.toBeInTheDocument();
  });

  it("shows Match, the detected language, that this rule matched, and its keywords", async () => {
    const { user } = await openEditor();
    await run(user, "you are such a LOSER");
    expect(result().getByText("Match")).toBeInTheDocument();
    expect(result().getByText("Detected language: English")).toBeInTheDocument();
    expect(result().getByText("This rule matched")).toBeInTheDocument();
    expect(result().getByText("loser")).toBeInTheDocument();
    expect(result().queryByText("Other active rules that matched:")).not.toBeInTheDocument();
  });

  it("shows No match with the number of active rules tested (rule_08 is off)", async () => {
    const { user } = await openEditor();
    await run(user, "have a nice day");
    expect(result().getByText("No match")).toBeInTheDocument();
    expect(result().getByText("None of the 7 active rules matched this sentence.")).toBeInTheDocument();
    expect(result().queryByText("Match")).not.toBeInTheDocument();
  });

  it("does not use inactive rules", async () => {
    const { user } = await openEditor();
    await run(user, "you won a prize");
    expect(result().getByText("No match")).toBeInTheDocument();
  });

  it("finds Hebrew with prefixes and endings, and names the Hebrew keyword", async () => {
    const { user } = await openEditor();
    await run(user, "והדבילים האלה");
    expect(result().getByText("Detected language: Hebrew")).toBeInTheDocument();
    expect(result().getByText("This rule matched")).toBeInTheDocument();
    expect(result().getByText("דביל")).toHaveAttribute("lang", "he");
  });

  it("applies normalization (0/1/@, case, repeated letters)", async () => {
    const { user } = await openEditor();
    await run(user, "IDI0T");
    expect(result().getByText("This rule matched")).toBeInTheDocument();
    await run(user, "what a loooooser");
    expect(result().getByText("This rule matched")).toBeInTheDocument();
  });

  it("tells when only other rules matched, and which", async () => {
    const { user } = await openEditor("rule_01");
    await run(user, "don't tell anyone");
    expect(result().getByText("Match")).toBeInTheDocument();
    expect(result().getByText("This rule did not match")).toBeInTheDocument();
    expect(result().getByText("Other active rules that matched:")).toBeInTheDocument();
    expect(result().getByText("rule_05")).toBeInTheDocument();
    expect(result().getByText("don't tell")).toBeInTheDocument();
  });

  it("tests the unsaved draft: a keyword added in the draft matches, a removed one does not", async () => {
    const { user, api } = await openEditor();
    await run(user, "you jerk");
    expect(result().getByText("No match")).toBeInTheDocument();

    await user.type(textbox("Add an English keyword"), "jerk{Enter}");
    // The draft changed after the test: the old result is gone until Test is pressed again.
    expect(result().queryByText("No match")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Test" }));
    expect(result().getByText("This rule matched")).toBeInTheDocument();
    expect(result().getByText("jerk")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Remove jerk" }));
    await run(user, "you jerk");
    expect(result().getByText("No match")).toBeInTheDocument();
    // Nothing was saved: the stored rule is the original.
    expect((await api.listRules()).items[0]).toEqual(demoRules[0]);
  });

  it("leaves a rule that is switched off in the draft out of the test and says so", async () => {
    const { user } = await openEditor();
    await user.click(screen.getByRole("switch", { name: "Rule status" }));
    await run(user, "you loser");
    expect(result().getByText("No match")).toBeInTheDocument();
    expect(result().getByText("None of the 6 active rules matched this sentence.")).toBeInTheDocument();
    expect(result().getByText("This rule is off in your draft, so it was not part of the test.")).toBeInTheDocument();
  });

  it("includes an inactive rule once the draft switches it on", async () => {
    const { user } = await openEditor("rule_08");
    await user.click(screen.getByRole("switch", { name: "Rule status" }));
    await run(user, "you won a prize");
    expect(result().getByText("This rule matched")).toBeInTheDocument();
  });

  it("hides a result when the sentence changes", async () => {
    const { user } = await openEditor();
    await run(user, "you loser");
    expect(result().getByText("Match")).toBeInTheDocument();
    await user.type(sample(), "!");
    expect(result().queryByText("Match")).not.toBeInTheDocument();
    expect(result().getByText("The sentence or the rule changed. Press Test again.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Test" }));
    expect(result().getByText("Match")).toBeInTheDocument();
  });

  it("hides a result when the category, severity or reason of the draft changes", async () => {
    const { user } = await openEditor();
    await run(user, "you loser");
    await user.click(screen.getByRole("radio", { name: "High" }));
    expect(result().queryByText("Match")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Test" }));
    expect(result().getByText("Match")).toBeInTheDocument();
    await user.selectOptions(screen.getByRole("combobox", { name: "Category" }), "scam");
    expect(result().queryByText("Match")).not.toBeInTheDocument();
  });

  it("asks for a sentence when it is empty", async () => {
    const { user } = await openEditor();
    await user.click(screen.getByRole("button", { name: "Test" }));
    expect(result().getByText("Type a sample sentence first.")).toBeInTheDocument();
    await user.type(sample(), "   ");
    await user.click(screen.getByRole("button", { name: "Test" }));
    expect(result().getByText("Type a sample sentence first.")).toBeInTheDocument();
  });

  it("does not test an invalid draft, and tests again once it is fixed", async () => {
    const { user } = await openEditor();
    await user.clear(screen.getByRole("textbox", { name: "English" }));
    await run(user, "you loser");
    expect(result().getByText(/Fix the problems listed below before testing/)).toBeInTheDocument();
    expect(result().queryByText("Match")).not.toBeInTheDocument();
    await user.type(screen.getByRole("textbox", { name: "English" }), "Insult.");
    await user.click(screen.getByRole("button", { name: "Test" }));
    expect(result().getByText("Match")).toBeInTheDocument();
  });

  it("does not test a self-harm draft that still has rewrites", async () => {
    const { user } = await openEditor();
    await user.selectOptions(screen.getByRole("combobox", { name: "Category" }), "self_harm");
    await run(user, "you loser");
    expect(result().getByText(/Fix the problems listed below before testing/)).toBeInTheDocument();
  });

  it("makes no API call, writes no storage and logs nothing while testing", async () => {
    const base = createMockApiClient({ latencyMs: 0, scenario: "demo" });
    const spies = {
      login: vi.spyOn(base, "login"),
      logout: vi.spyOn(base, "logout"),
      listRules: vi.spyOn(base, "listRules"),
      updateRule: vi.spyOn(base, "updateRule"),
      listReports: vi.spyOn(base, "listReports"),
      getStats: vi.spyOn(base, "getStats"),
    };
    const { user } = await openEditor("rule_01", { client: base });
    for (const spy of Object.values(spies)) spy.mockClear();
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const logs = (["log", "info", "warn", "error", "debug"] as const).map((method) => vi.spyOn(console, method));
    const setItem = vi.spyOn(Storage.prototype, "setItem");

    await run(user, "super secret sample: you loser");
    await run(user, "have a nice day");
    await run(user, "don't tell anyone");

    for (const [name, spy] of Object.entries(spies)) expect(spy, name).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(setItem).not.toHaveBeenCalled();
    for (const log of logs) expect(log).not.toHaveBeenCalled();
    expect(localStorage.length + sessionStorage.length).toBe(0);
    fetchSpy.mockRestore();
    setItem.mockRestore();
    for (const log of logs) log.mockRestore();
  });

  it("matches what a direct matchText call says for the same rules", async () => {
    const { user } = await openEditor("rule_01");
    for (const text of ["you loser", "don't tell anyone, you idiot", "have a nice day", "אל תספרי דביל"]) {
      const direct = matchText(text, compileRules(demoRules.filter((rule) => rule.active)), "comment");
      await run(user, text);
      expect(Boolean(result().queryByText("Match")), text).toBe(direct.matched);
      expect(Boolean(result().queryByText("This rule matched")), text).toBe(direct.matchedRuleIds.includes("rule_01"));
      for (const id of direct.matchedRuleIds.filter((ruleId) => ruleId !== "rule_01")) expect(result().getByText(id), text).toBeInTheDocument();
    }
  });
});

describe("rule editor: states", () => {
  it("shows loading first", async () => {
    const base = createMockApiClient({ latencyMs: 0, scenario: "demo" });
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    let calls = 0;
    const client: ApiClient = {
      ...base,
      listRules: async () => {
        calls += 1;
        if (calls === 2) await gate; // the editor's own load
        return base.listRules();
      },
    };
    const user = userEvent.setup();
    renderApp({ client });
    await signInThroughUi(user);
    await user.click(await screen.findByRole("link", { name: "Edit rule_01" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Loading…");
    // The title is already there while loading, and the form is not.
    expect(screen.getByRole("heading", { level: 1, name: "Edit rule" })).toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "Category" })).not.toBeInTheDocument();
    release();
    expect(await screen.findByRole("combobox", { name: "Category" })).toBeInTheDocument();
    expect(screen.queryByText("Loading…")).not.toBeInTheDocument();
  });

  it("says so when the rule does not exist, and offers the way back", async () => {
    const user = userEvent.setup();
    renderApp({ route: "/rules/nope", mock: { scenario: "demo" } });
    await signInThroughUi(user);
    expect(await screen.findByText("This rule does not exist.")).toBeInTheDocument();
    expect(screen.getByText(/no rule with the ID "nope"/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Save" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("link", { name: "Back to rules" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Rules" })).toBeInTheDocument();
  });

  it("shows an error with Retry, and the editor after a successful retry", async () => {
    const base = createMockApiClient({ latencyMs: 0, scenario: "demo" });
    let calls = 0;
    const client: ApiClient = {
      ...base,
      listRules: async () => {
        calls += 1;
        if (calls === 2) throw new ApiError(500, "INTERNAL_ERROR", "x");
        return base.listRules();
      },
    };
    const user = userEvent.setup();
    renderApp({ client });
    await signInThroughUi(user);
    await user.click(await screen.findByRole("link", { name: "Edit rule_01" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong while loading");
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("combobox", { name: "Category" })).toHaveValue("harassment");
  });

  it("returns to sign-in when the session has expired", async () => {
    const base = createMockApiClient({ latencyMs: 0, scenario: "demo" });
    let calls = 0;
    const client: ApiClient = {
      ...base,
      listRules: async () => {
        calls += 1;
        if (calls === 2) throw new ApiError(401, "UNAUTHENTICATED", "Authentication required.");
        return base.listRules();
      },
    };
    const user = userEvent.setup();
    renderApp({ client });
    await signInThroughUi(user);
    await user.click(await screen.findByRole("link", { name: "Edit rule_01" }));
    expect(await screen.findByRole("heading", { name: "Team sign-in" })).toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "Category" })).not.toBeInTheDocument();
  });
});

describe("rule editor in Hebrew", () => {
  it("uses Hebrew labels, keeps RTL, and shows the character counter in reading order", async () => {
    await openEditor("rule_01", { language: "he" });
    expect(screen.getByRole("combobox", { name: "קטגוריה" })).toHaveValue("harassment");
    expect(screen.getByRole("radio", { name: "בינונית" })).toBeChecked();
    expect(screen.getByRole("switch", { name: "מצב הכלל" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "שמירה" })).toBeDisabled(); // nothing changed yet
    expect(screen.getByRole("button", { name: "ביטול" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "תיבת בדיקה" })).toBeInTheDocument();
    expect(document.documentElement.dir).toBe("rtl");
    const counters = screen.getAllByText("24 / 500");
    expect(counters).toHaveLength(2);
    for (const counter of counters) expect(counter.closest("bdi")).toHaveAttribute("dir", "ltr");
  });

  it("tests in Hebrew: labels, Match with Hebrew keyword, and No match", async () => {
    const { user } = await openEditor("rule_01", { language: "he" });
    const box = within(screen.getByRole("heading", { name: "תיבת בדיקה" }).closest("section")!);
    await user.type(screen.getByRole("textbox", { name: "משפט לדוגמה" }), "והמטומטמת הזאת");
    await user.click(screen.getByRole("button", { name: "בדיקה" }));
    expect(box.getByText("יש התאמה")).toBeInTheDocument();
    expect(box.getByText("השפה שזוהתה: עברית")).toBeInTheDocument();
    expect(box.getByText("הכלל הזה התאים")).toBeInTheDocument();
    expect(box.getByText("מטומטם")).toHaveAttribute("dir", "rtl");
    await user.clear(screen.getByRole("textbox", { name: "משפט לדוגמה" }));
    await user.type(screen.getByRole("textbox", { name: "משפט לדוגמה" }), "יום יפה היום");
    await user.click(screen.getByRole("button", { name: "בדיקה" }));
    expect(box.getByText("אין התאמה")).toBeInTheDocument();
    expect(box.getByText("אף אחד מ-7 הכללים הפעילים לא התאים למשפט הזה.")).toBeInTheDocument();
  });

  it("explains the self-harm conflict in Hebrew without deleting the rewrites", async () => {
    const { user } = await openEditor("rule_01", { language: "he" });
    await user.selectOptions(screen.getByRole("combobox", { name: "קטגוריה" }), "self_harm");
    expect(screen.getAllByText("בכלל פגיעה עצמית אסור שיהיו ניסוחים חלופיים. יש להסיר אותם או לבחור קטגוריה אחרת.").length).toBeGreaterThan(0);
    expect(screen.getByRole("textbox", { name: "ניסוח חלופי 1 בעברית" })).toHaveValue("אני לא מסכימה עם מה שכתבת.");
    await waitFor(() => expect(screen.getAllByRole("button", { name: "הוספת ניסוח" })[0]).toBeDisabled());
  });
});
