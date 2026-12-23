import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ApiError, createMockApiClient, type ApiClient, type MockScenario } from "../api";
import { demoRules } from "../api/demoRules";
import { renderApp } from "../test/renderApp";
import { signInThroughUi } from "../test/signIn";

type Lang = "en" | "he";

function watched(scenario: MockScenario = "demo", override: (base: ApiClient) => Partial<ApiClient> = () => ({})) {
  const base = createMockApiClient({ latencyMs: 0, scenario });
  const updateRule = vi.fn(override(base).updateRule ?? base.updateRule);
  const listRules = vi.fn(override(base).listRules ?? base.listRules);
  return { base, updateRule, listRules, client: { ...base, updateRule, listRules } as ApiClient };
}

async function openList(client: ApiClient, language: Lang = "en") {
  const user = userEvent.setup();
  const view = renderApp({ language, client });
  await signInThroughUi(user, language);
  await screen.findByText("rule_08");
  return { user, ...view };
}

const sw = (ruleId: string, language: Lang = "en") => screen.getByRole("switch", { name: language === "en" ? `Status of ${ruleId}` : `מצב של ${ruleId}` });
const rowOf = (ruleId: string) => within(screen.getByText(ruleId).closest("tr")!);
const stored = async (api: ApiClient, id: string) => (await api.listRules()).items.find((rule) => rule.ruleId === id)!;

describe("rules list: interactive status switches", () => {
  it("turns a rule off with the same update method, sending only the status, and refreshes the list", async () => {
    const { client, updateRule, listRules, base } = watched();
    const { user } = await openList(client);
    const loads = listRules.mock.calls.length;
    await user.click(sw("rule_01"));
    await waitFor(() => expect(sw("rule_01")).toHaveAttribute("aria-checked", "false"));
    expect(updateRule).toHaveBeenCalledTimes(1);
    expect(updateRule).toHaveBeenCalledWith("rule_01", { active: false });
    expect(rowOf("rule_01").getByText("Off")).toBeInTheDocument();
    expect(screen.getByText("8 rules · 6 on")).toBeInTheDocument();
    await waitFor(() => expect(listRules.mock.calls.length).toBe(loads + 1));
    expect((await stored(base, "rule_01")).active).toBe(false);
    // Only the status changed.
    expect(await stored(base, "rule_01")).toEqual({ ...demoRules[0], active: false });
  });

  it("turns an off rule on, and works with the keyboard", async () => {
    const { client, updateRule } = watched();
    const { user } = await openList(client);
    sw("rule_08").focus();
    await user.keyboard("{Enter}");
    await waitFor(() => expect(sw("rule_08")).toHaveAttribute("aria-checked", "true"));
    expect(updateRule).toHaveBeenCalledWith("rule_08", { active: true });
    expect(screen.getByText("8 rules · 8 on")).toBeInTheDocument();
  });

  it("shows the new status at once, blocks the switch during the request, and sends one request for repeated clicks", async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const { client, updateRule } = watched("demo", (base) => ({
      updateRule: async (id, update) => {
        await gate;
        return base.updateRule(id, update);
      },
    }));
    const { user } = await openList(client);
    await user.dblClick(sw("rule_02"));
    expect(sw("rule_02")).toBeDisabled();
    expect(sw("rule_02")).toHaveAttribute("aria-checked", "false");
    expect(rowOf("rule_02").getByText("Off")).toBeInTheDocument();
    await user.click(sw("rule_02"));
    expect(updateRule).toHaveBeenCalledTimes(1);
    release();
    await waitFor(() => expect(sw("rule_02")).toBeEnabled());
    expect(updateRule).toHaveBeenCalledTimes(1);
    expect(sw("rule_02")).toHaveAttribute("aria-checked", "false");
  });

  it("lets different rules change at the same time, each with its own request", async () => {
    const { client, updateRule, base } = watched();
    const { user } = await openList(client);
    await user.click(sw("rule_01"));
    await user.click(sw("rule_02"));
    await waitFor(() => expect(sw("rule_02")).toBeEnabled());
    await waitFor(() => expect(sw("rule_01")).toBeEnabled());
    expect(updateRule.mock.calls.map((call) => call[0]).sort()).toEqual(["rule_01", "rule_02"]);
    expect((await stored(base, "rule_01")).active).toBe(false);
    expect((await stored(base, "rule_02")).active).toBe(false);
    expect(screen.getByText("8 rules · 5 on")).toBeInTheDocument();
  });
});

describe("rules list: a failed status change", () => {
  it("restores the previous status, explains it next to that row only, and stores nothing", async () => {
    const { client, base } = watched("saveError");
    const { user } = await openList(client);
    await user.click(sw("rule_01"));
    expect(await rowOf("rule_01").findByRole("alert")).toHaveTextContent("Could not change the status. It was restored. Try again.");
    expect(sw("rule_01")).toHaveAttribute("aria-checked", "true");
    expect(rowOf("rule_01").getByText("On")).toBeInTheDocument();
    expect(sw("rule_01")).toBeEnabled();
    expect(screen.getByText("8 rules · 7 on")).toBeInTheDocument();
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect((await stored(base, "rule_01")).active).toBe(true);
  });

  it("restores an off rule to off, too", async () => {
    const { client } = watched("saveError");
    const { user } = await openList(client);
    await user.click(sw("rule_08"));
    await screen.findByRole("alert");
    expect(sw("rule_08")).toHaveAttribute("aria-checked", "false");
    expect(rowOf("rule_08").getByText("Off")).toBeInTheDocument();
  });

  it("clears the message and succeeds when the retry works", async () => {
    let calls = 0;
    const { client, base } = watched("demo", (real) => ({
      updateRule: async (id, update) => {
        calls += 1;
        if (calls === 1) throw new ApiError(500, "INTERNAL_ERROR", "x");
        return real.updateRule(id, update);
      },
    }));
    const { user } = await openList(client);
    await user.click(sw("rule_03"));
    await screen.findByRole("alert");
    await user.click(sw("rule_03"));
    await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
    await waitFor(() => expect(sw("rule_03")).toHaveAttribute("aria-checked", "false"));
    expect((await stored(base, "rule_03")).active).toBe(false);
  });

  it.each([
    [new ApiError(0, "NETWORK", "x"), "Can't reach the server. The status was restored. Try again."],
    [new ApiError(404, "NOT_FOUND", "x"), "This rule no longer exists. Refresh the list."],
    [new ApiError(400, "INVALID_INPUT", "x"), "The server did not accept the change. The status was restored."],
  ])("explains %#", async (error, message) => {
    const { client } = watched("demo", () => ({ updateRule: async () => Promise.reject(error) }));
    const { user } = await openList(client);
    await user.click(sw("rule_01"));
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(sw("rule_01")).toHaveAttribute("aria-checked", "true");
  });

  it("returns to sign-in when the session expired (401)", async () => {
    const { client } = watched("demo", () => ({ updateRule: async () => Promise.reject(new ApiError(401, "UNAUTHENTICATED", "x")) }));
    const { user } = await openList(client);
    await user.click(sw("rule_01"));
    expect(await screen.findByRole("heading", { name: "Team sign-in" })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

describe("rules list: a stored change with a failed refresh", () => {
  it("keeps the new status, says the refresh failed (not the update), and Refresh recovers", async () => {
    let failRefresh = false;
    const { client, base } = watched("demo", (real) => ({
      updateRule: async (id, update) => {
        const result = await real.updateRule(id, update);
        failRefresh = true;
        return result;
      },
      listRules: async () => {
        if (failRefresh) throw new ApiError(500, "INTERNAL_ERROR", "x");
        return real.listRules();
      },
    }));
    const { user } = await openList(client);
    await user.click(sw("rule_01"));
    expect(await screen.findByText("The change was saved, but the list could not be refreshed.")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(sw("rule_01")).toHaveAttribute("aria-checked", "false"); // what the server stored
    expect(sw("rule_01")).toBeEnabled();
    expect((await stored(base, "rule_01")).active).toBe(false);
    failRefresh = false;
    await user.click(screen.getByRole("button", { name: "Refresh" }));
    await waitFor(() => expect(screen.queryByText(/could not be refreshed/)).not.toBeInTheDocument());
    expect(sw("rule_01")).toHaveAttribute("aria-checked", "false");
  });

  it("returns to sign-in on a 401 while refreshing", async () => {
    let expired = false;
    const { client } = watched("demo", (real) => ({
      updateRule: async (id, update) => {
        const result = await real.updateRule(id, update);
        expired = true;
        return result;
      },
      listRules: async () => {
        if (expired) throw new ApiError(401, "UNAUTHENTICATED", "x");
        return real.listRules();
      },
    }));
    const { user } = await openList(client);
    await user.click(sw("rule_01"));
    expect(await screen.findByRole("heading", { name: "Team sign-in" })).toBeInTheDocument();
  });
});

describe("rules list: other behavior", () => {
  it("still opens the editor from Edit after a status change, and the editor shows the new status", async () => {
    const { client } = watched();
    const { user } = await openList(client);
    await user.click(sw("rule_01"));
    await waitFor(() => expect(sw("rule_01")).toHaveAttribute("aria-checked", "false"));
    await user.click(screen.getByRole("link", { name: "Edit rule_01" }));
    expect(await screen.findByRole("switch", { name: "Rule status" })).toHaveAttribute("aria-checked", "false");
  });

  it("works in Hebrew: labels, count and the failure message", async () => {
    const { client } = watched("saveError");
    const { user } = await openList(client, "he");
    expect(screen.getByText("8 כללים · 7 פעילים")).toBeInTheDocument();
    await user.click(sw("rule_01", "he"));
    expect(await screen.findByRole("alert")).toHaveTextContent("אי אפשר היה לשנות את המצב. המצב הקודם הוחזר. אפשר לנסות שוב.");
    expect(sw("rule_01", "he")).toHaveAttribute("aria-checked", "true");
  });

  it("changes a status in Hebrew and shows the Hebrew On/Off text", async () => {
    const { client, updateRule } = watched();
    const { user } = await openList(client, "he");
    await user.click(sw("rule_01", "he"));
    await waitFor(() => expect(sw("rule_01", "he")).toHaveAttribute("aria-checked", "false"));
    expect(rowOf("rule_01").getByText("כבוי")).toBeInTheDocument();
    expect(updateRule).toHaveBeenCalledWith("rule_01", { active: false });
    expect(screen.getByText("8 כללים · 6 פעילים")).toBeInTheDocument();
  });
});

describe("rules list: concurrent updates and stale refreshes", () => {
  /** A listRules whose answers (after the first load) are held until the test releases them. The snapshot is taken when the call is made, like a server answering at that moment. */
  function heldRefreshes() {
    const held: Array<{ release: () => void }> = [];
    let calls = 0;
    const setup = watched("demo", (real) => ({
      listRules: async () => {
        calls += 1;
        const snapshot = await real.listRules();
        if (calls === 1) return snapshot; // the first load is not held
        await new Promise<void>((resolve) => held.push({ release: resolve }));
        return snapshot;
      },
    }));
    return { ...setup, held };
  }

  it("an older refresh answered late cannot bring back an older status of another rule", async () => {
    const { client, held } = heldRefreshes();
    const { user } = await openList(client);

    await user.click(sw("rule_01")); // update A, then refresh A starts (its snapshot still has rule_02 on)
    await waitFor(() => expect(held).toHaveLength(1));
    await user.click(sw("rule_02")); // update B, then refresh B starts (its snapshot has both off)
    await waitFor(() => expect(held).toHaveLength(2));

    held[1]!.release(); // refresh B arrives first
    await waitFor(() => expect(sw("rule_02")).toHaveAttribute("aria-checked", "false"));
    held[0]!.release(); // the older refresh A arrives late, with rule_02 still on
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(sw("rule_01")).toHaveAttribute("aria-checked", "false");
    expect(sw("rule_02")).toHaveAttribute("aria-checked", "false");
    expect(screen.getByText("8 rules · 5 on")).toBeInTheDocument();
  });

  it("a refresh answered while another rule's update is still running does not undo that rule's new status", async () => {
    let releaseB!: () => void;
    const gateB = new Promise<void>((resolve) => (releaseB = resolve));
    const { client } = watched("demo", (real) => ({
      updateRule: async (id, update) => {
        if (id === "rule_02") await gateB;
        return real.updateRule(id, update);
      },
    }));
    const { user } = await openList(client);
    await user.click(sw("rule_02")); // B is pending: shown off, not stored yet
    await user.click(sw("rule_01")); // A completes and refreshes; that refresh still has rule_02 on
    await waitFor(() => expect(sw("rule_01")).toHaveAttribute("aria-checked", "false"));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(sw("rule_02")).toHaveAttribute("aria-checked", "false"); // still the pending status
    releaseB();
    await waitFor(() => expect(sw("rule_02")).toBeEnabled());
    expect(sw("rule_02")).toHaveAttribute("aria-checked", "false");
    expect(screen.getByText("8 rules · 5 on")).toBeInTheDocument();
  });
});
