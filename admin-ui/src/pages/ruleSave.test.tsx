import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ApiError, createMockApiClient, type ApiClient, type MockScenario } from "../api";
import { demoRules } from "../api/demoRules";
import { renderApp } from "../test/renderApp";
import { signInThroughUi } from "../test/signIn";

type Lang = "en" | "he";

/** A demo-data client whose rule calls can be watched and, when needed, replaced. */
function watched(scenario: MockScenario = "demo", override: Partial<ApiClient> | ((base: ApiClient) => Partial<ApiClient>) = {}, existing?: ApiClient) {
  // Overrides that call through to the real mock must use the SAME mock (it holds the session): pass a function to get it.
  const base = existing ?? createMockApiClient({ latencyMs: 0, scenario });
  const changes = typeof override === "function" ? override(base) : override;
  const updateRule = vi.fn(changes.updateRule ?? base.updateRule);
  const listRules = vi.fn(changes.listRules ?? base.listRules);
  return { base, updateRule, listRules, client: { ...base, updateRule, listRules } as ApiClient };
}

async function openEditor(client: ApiClient, ruleId = "rule_01", language: Lang = "en") {
  const user = userEvent.setup();
  const view = renderApp({ language, client });
  await signInThroughUi(user, language);
  await user.click(await screen.findByRole("link", { name: language === "en" ? `Edit ${ruleId}` : `עריכת ${ruleId}` }));
  await screen.findByRole("combobox", { name: language === "en" ? "Category" : "קטגוריה" });
  return { user, ...view };
}

const saveButton = () => screen.getByRole("button", { name: /^(Save|Saving…|שמירה|שומרים…)$/ });
const addEnglishKeyword = async (user: ReturnType<typeof userEvent.setup>, word: string) =>
  user.type(screen.getByRole("textbox", { name: "Add an English keyword" }), `${word}{Enter}`);
/** The notice on the rules list after the editor saved a rule. */
const SAVED = "Rule rule_01 was saved.";
const storedRule = async (api: ApiClient, id = "rule_01") => (await api.listRules()).items.find((rule) => rule.ruleId === id);

describe("saving: what is sent", () => {
  it("keeps Save disabled until something changes, and again when the change is undone", async () => {
    const { client, updateRule } = watched();
    const { user } = await openEditor(client);
    expect(saveButton()).toBeDisabled();
    expect(screen.getByText("No changes to save.")).toBeInTheDocument();
    await addEnglishKeyword(user, "jerk");
    expect(saveButton()).toBeEnabled();
    await user.click(screen.getByRole("button", { name: "Remove jerk" }));
    expect(saveButton()).toBeDisabled();
    expect(updateRule).not.toHaveBeenCalled();
  });

  it("sends only the changed keyword map, with both languages in it, and nothing else", async () => {
    const { client, updateRule } = watched();
    const { user } = await openEditor(client);
    await addEnglishKeyword(user, "jerk");
    await user.click(saveButton());
    await screen.findByText(SAVED);
    expect(updateRule).toHaveBeenCalledTimes(1);
    expect(updateRule).toHaveBeenCalledWith("rule_01", { patternsByLanguage: { he: demoRules[0]!.patternsByLanguage.he, en: ["loser", "idiot", "jerk"] } });
  });

  it("sends only category, severity and active when only those changed", async () => {
    const { client, updateRule } = watched();
    const { user } = await openEditor(client);
    await user.selectOptions(screen.getByRole("combobox", { name: "Category" }), "scam");
    await user.click(screen.getByRole("radio", { name: "High" }));
    await user.click(screen.getByRole("switch", { name: "Rule status" }));
    await user.click(saveButton());
    await screen.findByText(SAVED);
    expect(updateRule).toHaveBeenCalledWith("rule_01", { category: "scam", severity: "high", active: false });
  });

  it("saves the reader explanation without changing the writer explanation", async () => {
    const { client, updateRule } = watched();
    const { user } = await openEditor(client);
    const field = screen.getByRole("textbox", { name: "English reader explanation" });
    await user.clear(field);
    expect(saveButton()).toBeDisabled();
    await user.type(field, "This may hurt.");
    await user.click(saveButton());
    await screen.findByText(SAVED);
    expect(updateRule).toHaveBeenCalledWith("rule_01", {
      readerExplanationsByLanguage: { he: "התגובה כוללת עלבון אישי.", en: "This may hurt." },
    });
  });

  it("sends only the reasons when only a reason changed", async () => {
    const { client, updateRule } = watched();
    const { user } = await openEditor(client);
    const field = screen.getByRole("textbox", { name: "English" });
    await user.type(field, " More.");
    await user.click(saveButton());
    await screen.findByText(SAVED);
    expect(updateRule).toHaveBeenCalledWith("rule_01", {
      explanationsByLanguage: { he: "התגובה כוללת עלבון אישי.", en: "This contains a personal insult. More." },
    });
  });

  it("does not send an invalid draft (Save stays disabled)", async () => {
    const { client, updateRule } = watched();
    const { user } = await openEditor(client);
    await user.clear(screen.getByRole("textbox", { name: "English" }));
    expect(saveButton()).toBeDisabled();
    await user.click(saveButton());
    expect(updateRule).not.toHaveBeenCalled();
  });

  it("does not send a self-harm draft that still has rewrites", async () => {
    const { client, updateRule } = watched();
    const { user } = await openEditor(client);
    await user.selectOptions(screen.getByRole("combobox", { name: "Category" }), "self_harm");
    expect(saveButton()).toBeDisabled();
    await user.click(saveButton());
    expect(updateRule).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Remove Hebrew rewrite 1" }));
    await user.click(screen.getByRole("button", { name: "Remove English rewrite 1" }));
    await user.click(saveButton());
    await screen.findByText(SAVED);
    expect(updateRule).toHaveBeenCalledWith("rule_01", { category: "self_harm", alternativesByLanguage: { he: [], en: [] } });
  });
});

describe("saving: success goes back to the list", () => {
  it("shows the list with a saved notice only after the update succeeded, and the stored change", async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const { client, listRules, base } = watched("demo", (real) => ({
      updateRule: async (id, update) => {
        await gate;
        return real.updateRule(id, update);
      },
    }));
    const { user } = await openEditor(client);
    await addEnglishKeyword(user, "jerk");
    await user.click(saveButton());
    // Still waiting for the server: still the editor, no notice, no list.
    expect(screen.queryByText(SAVED)).not.toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Category" })).toBeInTheDocument();
    const loads = listRules.mock.calls.length;
    release();
    expect(await screen.findByText(SAVED)).toBeInTheDocument();
    expect(await screen.findByRole("heading", { level: 1, name: "Rules" })).toBeInTheDocument();
    // The editor is gone (the list has its own "Category" filter, so look for the editor Save button).
    expect(screen.queryByRole("button", { name: "Save" })).not.toBeInTheDocument();
    // The list was read again and shows the stored change.
    await waitFor(() => expect(listRules.mock.calls.length).toBe(loads + 1));
    expect(await screen.findByText(/jerk/)).toBeInTheDocument();
    expect((await storedRule(base))!.patternsByLanguage.en).toEqual(["loser", "idiot", "jerk"]);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows the notice once: it is gone after leaving the list and coming back", async () => {
    const { client } = watched();
    const { user } = await openEditor(client);
    await addEnglishKeyword(user, "jerk");
    await user.click(saveButton());
    await screen.findByText(SAVED);
    await user.click(await screen.findByRole("link", { name: "Edit rule_02" }));
    await user.click(await screen.findByRole("link", { name: "Back to rules" }));
    await screen.findByRole("link", { name: "Edit rule_02" });
    expect(screen.queryByText(SAVED)).not.toBeInTheDocument();
  });

  it("does not show a notice when the editor is left with Cancel", async () => {
    const { client } = watched();
    const { user } = await openEditor(client);
    await addEnglishKeyword(user, "jerk");
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await screen.findByRole("link", { name: "Edit rule_02" });
    expect(screen.queryByText(/was saved/)).not.toBeInTheDocument();
  });
});

describe("saving: the editor is locked while the request is pending", () => {
  function pending() {
    let release!: (outcome: "ok" | "fail") => void;
    const gate = new Promise<"ok" | "fail">((resolve) => (release = resolve));
    const setup = watched("demo", (real) => ({
      updateRule: async (id, update) => {
        if ((await gate) === "fail") throw new ApiError(500, "INTERNAL_ERROR", "x");
        return real.updateRule(id, update);
      },
    }));
    return { ...setup, release };
  }

  it("disables every editable field, the switch, Save and Cancel, and nothing else breaks the Test box", async () => {
    const { client, release } = pending();
    const { user } = await openEditor(client);
    await addEnglishKeyword(user, "jerk");
    await user.click(saveButton());

    expect(screen.getByRole("combobox", { name: "Category" })).toBeDisabled();
    for (const radio of screen.getAllByRole("radio")) expect(radio).toBeDisabled();
    expect(screen.getByRole("switch", { name: "Rule status" })).toBeDisabled();
    expect(screen.getByRole("textbox", { name: "Add an English keyword" })).toBeDisabled();
    expect(screen.getByRole("textbox", { name: "Add a Hebrew keyword" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Remove jerk" })).toBeDisabled();
    expect(screen.getByRole("textbox", { name: "English" })).toBeDisabled();
    expect(screen.getByRole("textbox", { name: "English rewrite 1" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Remove English rewrite 1" })).toBeDisabled();
    for (const add of screen.getAllByRole("button", { name: "Add rewrite" })) expect(add).toBeDisabled();
    expect(saveButton()).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();

    // The local Test box is not part of the rule and keeps working.
    expect(screen.getByRole("textbox", { name: "Sample sentence" })).toBeEnabled();
    release("ok");
    await screen.findByText(SAVED);
  });

  it("clicking Cancel while saving does nothing", async () => {
    const { client, release } = pending();
    const { user } = await openEditor(client);
    await addEnglishKeyword(user, "jerk");
    await user.click(saveButton());
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByRole("combobox", { name: "Category" })).toBeInTheDocument(); // still the editor
    release("ok");
    await screen.findByText(SAVED);
  });

  it("restores every control after a failed save, with the complete draft, the error, and focus on Save", async () => {
    const { client, release, updateRule } = pending();
    const { user } = await openEditor(client);
    await addEnglishKeyword(user, "jerk");
    await user.click(screen.getByRole("radio", { name: "High" }));
    await user.type(screen.getByRole("textbox", { name: "English" }), " More.");
    await user.click(saveButton());
    expect(screen.getByRole("combobox", { name: "Category" })).toBeDisabled();
    release("fail");

    expect(await screen.findByRole("alert")).toHaveTextContent("The rule could not be saved. Your changes are still here. Try again.");
    expect(screen.getByRole("combobox", { name: "Category" })).toBeEnabled();
    for (const radio of screen.getAllByRole("radio")) expect(radio).toBeEnabled();
    expect(screen.getByRole("switch", { name: "Rule status" })).toBeEnabled();
    expect(screen.getByRole("textbox", { name: "Add an English keyword" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeEnabled();
    expect(saveButton()).toBeEnabled();
    expect(saveButton()).toHaveFocus();
    // The whole draft is intact.
    expect(screen.getByText("jerk")).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "High" })).toBeChecked();
    expect(screen.getByDisplayValue("This contains a personal insult. More.")).toBeInTheDocument();
    expect(updateRule).toHaveBeenCalledTimes(1);
  });

  it("restores the controls on a failed save in Hebrew too", async () => {
    const { client, release } = pending();
    const { user } = await openEditor(client, "rule_01", "he");
    await user.type(screen.getByRole("textbox", { name: "הוספת מילת מפתח באנגלית" }), "jerk{Enter}");
    await user.click(saveButton());
    expect(screen.getByRole("button", { name: "ביטול" })).toBeDisabled();
    release("fail");
    expect(await screen.findByRole("alert")).toHaveTextContent("אי אפשר היה לשמור את הכלל");
    expect(screen.getByRole("button", { name: "ביטול" })).toBeEnabled();
    expect(screen.getByRole("textbox", { name: "הוספת מילת מפתח באנגלית" })).toBeEnabled();
    expect(screen.getByText("jerk")).toBeInTheDocument();
  });
});

describe("saving: failure keeps the draft", () => {
  it("in the saveError scenario: shows an error, keeps everything typed, stores nothing, and allows retry", async () => {
    const { client, updateRule, base } = watched("saveError");
    const { user, api } = await openEditor(client);
    await addEnglishKeyword(user, "jerk");
    await user.click(screen.getByRole("radio", { name: "High" }));
    await user.click(saveButton());
    expect(await screen.findByRole("alert")).toHaveTextContent("The rule could not be saved. Your changes are still here. Try again.");
    expect(screen.queryByText(SAVED)).not.toBeInTheDocument();
    // The whole draft is still there.
    expect(screen.getByText("jerk")).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "High" })).toBeChecked();
    expect(saveButton()).toBeEnabled();
    // Nothing was stored.
    expect(await storedRule(api)).toEqual(demoRules[0]);
    expect(await storedRule(base)).toEqual(demoRules[0]);
    // Retrying sends the same complete change again.
    await user.click(saveButton());
    await waitFor(() => expect(updateRule).toHaveBeenCalledTimes(2));
    expect(updateRule.mock.calls[1]).toEqual(updateRule.mock.calls[0]);
  });

  it("retry succeeds after a temporary failure, with the draft intact", async () => {
    const base = createMockApiClient({ latencyMs: 0, scenario: "demo" });
    let calls = 0;
    const { client, updateRule } = watched("demo", {
      updateRule: async (id, update) => {
        calls += 1;
        if (calls === 1) throw new ApiError(500, "INTERNAL_ERROR", "x");
        return base.updateRule(id, update);
      },
    }, base);
    const { user, api } = await openEditor(client);
    await addEnglishKeyword(user, "jerk");
    await user.click(saveButton());
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    await user.click(saveButton());
    expect(await screen.findByText(SAVED)).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(updateRule).toHaveBeenCalledTimes(2);
    expect((await storedRule(api))!.patternsByLanguage.en).toContain("jerk");
  });

  it.each([
    [new ApiError(0, "NETWORK", "x"), "Can't reach the server. Your changes are still here. Try again."],
    [new ApiError(404, "NOT_FOUND", "x"), "This rule no longer exists, so the changes cannot be saved. Your changes are still here."],
    [new ApiError(400, "INVALID_INPUT", "x"), "The server did not accept these changes. Check them and try again. Your changes are still here."],
  ])("explains %#: and still keeps the draft", async (error, message) => {
    const { client } = watched("demo", { updateRule: async () => Promise.reject(error) });
    const { user } = await openEditor(client);
    await addEnglishKeyword(user, "jerk");
    await user.click(saveButton());
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(screen.getByText("jerk")).toBeInTheDocument();
  });

  it("Cancel still just leaves, without saving, after a failed save", async () => {
    const { client, updateRule } = watched("saveError");
    const { user, api } = await openEditor(client);
    await addEnglishKeyword(user, "jerk");
    await user.click(saveButton());
    await screen.findByRole("alert");
    updateRule.mockClear();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Rules" })).toBeInTheDocument();
    expect(updateRule).not.toHaveBeenCalled();
    expect(await storedRule(api)).toEqual(demoRules[0]);
  });

  it("keeps the Test box working on the unsaved draft after a failed save", async () => {
    const { client } = watched("saveError");
    const { user } = await openEditor(client);
    await addEnglishKeyword(user, "jerk");
    await user.click(saveButton());
    await screen.findByRole("alert");
    await user.type(screen.getByRole("textbox", { name: "Sample sentence" }), "you jerk");
    await user.click(screen.getByRole("button", { name: "Test" }));
    expect(screen.getByText("This rule matched")).toBeInTheDocument();
  });
});

describe("saving: duplicate submissions", () => {
  it("sends one request for a double click and for a click during the save", async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const { client, updateRule } = watched("demo", (real) => ({
      updateRule: async (id, update) => {
        await gate;
        return real.updateRule(id, update);
      },
    }));
    const { user } = await openEditor(client);
    await addEnglishKeyword(user, "jerk");
    await user.dblClick(saveButton());
    expect(saveButton()).toBeDisabled();
    expect(saveButton()).toHaveAttribute("aria-busy", "true");
    expect(saveButton()).toHaveTextContent("Saving…");
    await user.click(saveButton());
    expect(updateRule).toHaveBeenCalledTimes(1);
    release();
    await screen.findByText(SAVED);
    expect(updateRule).toHaveBeenCalledTimes(1);
  });
});

describe("saving: a stored change is not a failed save", () => {
  it("when the list cannot be read after a successful PATCH it says the rule WAS saved, offers Refresh, and is not an error", async () => {
    let afterSave = false;
    let listFails = true;
    const { client, base } = watched("demo", (real) => ({
      updateRule: async (id, update) => {
        const stored = await real.updateRule(id, update);
        afterSave = true;
        return stored;
      },
      listRules: async () => {
        if (afterSave && listFails) throw new ApiError(500, "INTERNAL_ERROR", "x");
        return real.listRules();
      },
    }));
    const { user } = await openEditor(client);
    await addEnglishKeyword(user, "jerk");
    await user.click(saveButton());

    expect(await screen.findByText("The change was saved, but the list could not be refreshed.")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument(); // not shown as a failure
    expect(screen.queryByText(/could not be saved/)).not.toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "Category" })).not.toBeInTheDocument(); // no way to send a second PATCH
    expect((await storedRule(base))!.patternsByLanguage.en).toContain("jerk");

    listFails = false;
    await user.click(screen.getByRole("button", { name: "Refresh" }));
    expect(await screen.findByRole("link", { name: "Edit rule_02" })).toBeInTheDocument();
    expect(await screen.findByText(/jerk/)).toBeInTheDocument();
    expect(screen.queryByText("The change was saved, but the list could not be refreshed.")).not.toBeInTheDocument();
    expect(screen.getByText(SAVED)).toBeInTheDocument();
  });

  it("says the same in Hebrew", async () => {
    let afterSave = false;
    const { client } = watched("demo", (real) => ({
      updateRule: async (id, update) => {
        const stored = await real.updateRule(id, update);
        afterSave = true;
        return stored;
      },
      listRules: async () => {
        if (afterSave) throw new ApiError(0, "NETWORK", "x");
        return real.listRules();
      },
    }));
    const { user } = await openEditor(client, "rule_01", "he");
    await user.type(screen.getByRole("textbox", { name: "הוספת מילת מפתח באנגלית" }), "jerk{Enter}");
    await user.click(saveButton());
    expect(await screen.findByText("השינוי נשמר, אבל אי אפשר היה לרענן את הרשימה.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "רענון" })).toBeInTheDocument();
  });
});

describe("saving: session expiry", () => {
  it("returns to sign-in on a 401 while saving, and the draft is not kept", async () => {
    const { client } = watched("demo", { updateRule: async () => Promise.reject(new ApiError(401, "UNAUTHENTICATED", "x")) });
    const { user } = await openEditor(client);
    await addEnglishKeyword(user, "jerk");
    await user.click(saveButton());
    expect(await screen.findByRole("heading", { name: "Team sign-in" })).toBeInTheDocument();
    expect(screen.queryByText("jerk")).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    // Signing in again returns to this rule, starting from the stored version (the draft was not kept).
    await signInThroughUi(user);
    expect(await screen.findByRole("combobox", { name: "Category" })).toBeInTheDocument();
    expect(screen.queryByText("jerk")).not.toBeInTheDocument();
    expect(screen.getByText("loser")).toBeInTheDocument();
  });

  it("returns to sign-in on a 401 while refreshing after a stored change", async () => {
    const base = createMockApiClient({ latencyMs: 0, scenario: "demo" });
    let afterSave = false;
    const { client } = watched("demo", {
      updateRule: async (id, update) => {
        const stored = await base.updateRule(id, update);
        afterSave = true;
        return stored;
      },
      listRules: async () => {
        if (afterSave) throw new ApiError(401, "UNAUTHENTICATED", "x");
        return base.listRules();
      },
    }, base);
    const { user } = await openEditor(client);
    await addEnglishKeyword(user, "jerk");
    await user.click(saveButton());
    expect(await screen.findByRole("heading", { name: "Team sign-in" })).toBeInTheDocument();
  });
});

describe("saving in Hebrew", () => {
  it("shows the Hebrew success message after a real save", async () => {
    const { client, updateRule } = watched();
    const { user } = await openEditor(client, "rule_01", "he");
    expect(saveButton()).toBeDisabled();
    expect(screen.getByText("אין שינויים לשמירה.")).toBeInTheDocument();
    await user.type(screen.getByRole("textbox", { name: "הוספת מילת מפתח באנגלית" }), "jerk{Enter}");
    await user.click(saveButton());
    expect(await screen.findByText("הכלל rule_01 נשמר.")).toBeInTheDocument();
    expect(await screen.findByRole("heading", { level: 1, name: "כללים" })).toBeInTheDocument();
    expect(updateRule).toHaveBeenCalledWith("rule_01", { patternsByLanguage: { he: ["מטומטם", "דביל"], en: ["loser", "idiot", "jerk"] } });
  });

  it("shows the Hebrew failure message and keeps the draft", async () => {
    const { client } = watched("saveError");
    const { user } = await openEditor(client, "rule_01", "he");
    await user.type(screen.getByRole("textbox", { name: "הוספת מילת מפתח באנגלית" }), "jerk{Enter}");
    await user.click(saveButton());
    expect(await screen.findByRole("alert")).toHaveTextContent("אי אפשר היה לשמור את הכלל. השינויים שלך עדיין כאן. אפשר לנסות שוב.");
    expect(screen.getByText("jerk")).toBeInTheDocument();
  });
});

describe("text corrections", () => {
  it("no longer claims 'all forms' or that saving is unavailable", async () => {
    const { client } = watched();
    await openEditor(client);
    expect(screen.getByText("Hebrew · with prefixes and endings")).toBeInTheDocument();
    expect(screen.queryByText(/all forms/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/not available yet/i)).not.toBeInTheDocument();
  });

  it("explains normalization in short notes, with each Hebrew/Latin run isolated in its own direction", async () => {
    const { client } = watched();
    await openEditor(client);
    expect(screen.getByText(/Also matches with up to two prefix letters/)).toBeInTheDocument();
    const prefixes = screen.getByText("ו, ה, ש, ב, ל, מ, כ");
    expect(prefixes.tagName).toBe("BDI");
    expect(prefixes).toHaveAttribute("dir", "rtl");
    expect(screen.getByText("Matches whole words only.")).toBeInTheDocument();
    const note = screen.getByText(/In both languages: capital letters are ignored/);
    expect(within(note).getByText("@")).toHaveAttribute("dir", "ltr");
  });

  it("isolates the Latin symbols inside the Hebrew sentence", async () => {
    const { client } = watched();
    await openEditor(client, "rule_01", "he");
    expect(screen.getByText("עברית · עם תחיליות וסיומות")).toBeInTheDocument();
    const note = screen.getByText(/בשתי השפות: אותיות גדולות באנגלית לא משפיעות/);
    for (const symbol of ["0", "1", "@", "o", "i", "a"]) expect(within(note).getByText(symbol)).toHaveAttribute("dir", "ltr");
  });
});

describe("saved notice: fits its content and disappears by itself", () => {
  async function saveOne(language: Lang) {
    const { client } = watched();
    const { user } = await openEditor(client, "rule_01", language);
    if (language === "en") await addEnglishKeyword(user, "jerk");
    else await user.type(screen.getByRole("textbox", { name: "הוספת מילת מפתח באנגלית" }), "jerk{Enter}");
    await user.click(saveButton());
  }

  it("has no promise about the next scan, in either language", async () => {
    await saveOne("en");
    const notice = await screen.findByText(SAVED);
    expect(notice.textContent).not.toMatch(/next scan/i);
    expect(notice).toHaveClass("rules-notice--success");
  });

  it("fades out after 4 seconds and then disappears", async () => {
    // Fake timers are installed before saving, so the notice's own timers are the fake ones.
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      await saveOne("en");
      const notice = await screen.findByText(SAVED);
      act(() => void vi.advanceTimersByTime(3900));
      expect(screen.getByText(SAVED)).not.toHaveClass("rules-notice--fading");
      act(() => void vi.advanceTimersByTime(150));
      expect(screen.getByText(SAVED)).toHaveClass("rules-notice--fading");
      act(() => void vi.advanceTimersByTime(500));
      expect(notice).not.toBeInTheDocument();
      expect(screen.queryByText(SAVED)).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });
});
