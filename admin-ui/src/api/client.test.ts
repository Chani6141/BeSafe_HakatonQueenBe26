import { AdminRulesResponseSchema } from "@besafe/shared";
import { describe, expect, it, vi } from "vitest";
import officialRules from "../../../docs/mocks/admin.rules.response.json";
import error401 from "../../../docs/mocks/error-401.json";
import error404 from "../../../docs/mocks/error-404.json";
import error500 from "../../../docs/mocks/error-500.json";
import { ApiError, createApiClient, createMockApiClient, createMockTransport, MOCK_PASSWORD, type Transport } from "./index";

const fast = { latencyMs: 0 };

async function signedInClient(options: Parameters<typeof createMockApiClient>[0] = {}) {
  const client = createMockApiClient({ ...fast, ...options });
  await client.login(MOCK_PASSWORD);
  return client;
}

async function rejection(promise: Promise<unknown>): Promise<ApiError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(ApiError);
    return error as ApiError;
  }
  throw new Error("Expected the promise to reject");
}

describe("login", () => {
  it("resolves for the mock password", async () => {
    await expect(createMockApiClient(fast).login(MOCK_PASSWORD)).resolves.toBeUndefined();
  });

  it("rejects a wrong password with the official 401 body", async () => {
    const error = await rejection(createMockApiClient(fast).login("not-the-password"));
    expect(error.status).toBe(401);
    expect(error.code).toBe("UNAUTHENTICATED");
    expect(error.message).toBe(error401.error.message);
  });

  it("does not sign in after a wrong password", async () => {
    const client = createMockApiClient(fast);
    await rejection(client.login("nope"));
    expect((await rejection(client.listRules())).status).toBe(401);
  });

  it("rejects a blank password as invalid input (official 400)", async () => {
    const error = await rejection(createMockApiClient(fast).login("   "));
    expect(error.status).toBe(400);
    expect(error.code).toBe("INVALID_INPUT");
  });

  it("sends exactly the official login body", async () => {
    const transport = vi.fn<Transport>().mockResolvedValue({ status: 204 });
    await createApiClient(transport).login("secret");
    expect(transport).toHaveBeenCalledWith({
      method: "POST",
      path: "/admin/session",
      body: { password: "secret" },
    });
  });
});

describe("listRules", () => {
  it("requires a session", async () => {
    const error = await rejection(createMockApiClient(fast).listRules());
    expect(error.status).toBe(401);
  });

  it("returns the official rules mock by default, validated by the shared schema", async () => {
    const result = await (await signedInClient()).listRules();
    expect(result).toEqual(officialRules);
    expect(AdminRulesResponseSchema.safeParse(result).success).toBe(true);
    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({ ruleId: "rule_12", severity: "medium", active: true });
  });

  it("never lets a caller change the official mock", async () => {
    const client = await signedInClient();
    const first = await client.listRules();
    first.items[0]!.severity = "high";
    first.items.length = 0;
    const second = await client.listRules();
    expect(second).toEqual(officialRules);
  });
});

describe("mock scenarios", () => {
  it("demo: eight valid rules, seven active, severity taken from the data", async () => {
    const { items } = await (await signedInClient({ scenario: "demo" })).listRules();
    expect(items).toHaveLength(8);
    expect(items.filter((rule) => rule.active)).toHaveLength(7);
    expect(items.find((rule) => rule.category === "scam")?.active).toBe(false);
    expect(items.find((rule) => rule.category === "harassment")?.severity).toBe("medium");
  });

  it("empty: a valid response with no rules", async () => {
    const result = await (await signedInClient({ scenario: "empty" })).listRules();
    expect(result).toEqual({ items: [] });
  });

  it("error: the official 500 body", async () => {
    const error = await rejection((await signedInClient({ scenario: "error" })).listRules());
    expect(error.status).toBe(500);
    expect(error.code).toBe("INTERNAL_ERROR");
    expect(error.message).toBe(error500.error.message);
  });

  it("unauthorized: an expired session gets the official 401 body", async () => {
    const error = await rejection((await signedInClient({ scenario: "unauthorized" })).listRules());
    expect(error.status).toBe(401);
    expect(error.code).toBe("UNAUTHENTICATED");
  });

  it("slow: keeps the request pending until the delay has passed", async () => {
    vi.useFakeTimers();
    try {
      const client = createMockApiClient({ scenario: "slow", latencyMs: 2500, signedIn: true });
      let done = false;
      const pending = client.listRules().then(() => {
        done = true;
      });
      await vi.advanceTimersByTimeAsync(2000);
      expect(done).toBe(false);
      await vi.advanceTimersByTimeAsync(600);
      await pending;
      expect(done).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it("signedIn option starts with a valid session", async () => {
    const client = createMockApiClient({ ...fast, signedIn: true });
    await expect(client.listRules()).resolves.toBeDefined();
  });
});

describe("response validation", () => {
  it("rejects a 200 whose body breaks the shared schema", async () => {
    const transport: Transport = async () => ({ status: 200, body: { items: [{ ruleId: "rule_1" }] } });
    const error = await rejection(createApiClient(transport).listRules());
    expect(error.code).toBe("INVALID_RESPONSE");
  });

  it("rejects an object with unexpected keys (strict schemas)", async () => {
    const transport: Transport = async () => ({ status: 200, body: { ...officialRules, extra: true } });
    expect((await rejection(createApiClient(transport).listRules())).code).toBe("INVALID_RESPONSE");
  });

  it("maps an unrecognized error body to INVALID_RESPONSE but keeps the status", async () => {
    const transport: Transport = async () => ({ status: 503, body: "<html>bad gateway</html>" });
    const error = await rejection(createApiClient(transport).listRules());
    expect(error.status).toBe(503);
    expect(error.code).toBe("INVALID_RESPONSE");
  });

  it("maps a failing transport to NETWORK", async () => {
    const transport: Transport = async () => {
      throw new TypeError("Failed to fetch");
    };
    const error = await rejection(createApiClient(transport).login("x"));
    expect(error.status).toBe(0);
    expect(error.code).toBe("NETWORK");
  });

  it("treats a login that is not 204 as a failure", async () => {
    const transport: Transport = async () => ({ status: 200 });
    await rejection(createApiClient(transport).login("x"));
  });
});

describe("logout and routing", () => {
  it("logout ends the mock session", async () => {
    const client = await signedInClient();
    await expect(client.logout()).resolves.toBeUndefined();
    expect((await rejection(client.listRules())).status).toBe(401);
  });

  it("logout without a session is the official 401", async () => {
    const error = await rejection(createMockApiClient(fast).logout());
    expect(error.status).toBe(401);
    expect(error.code).toBe("UNAUTHENTICATED");
  });

  it("an unauthenticated rules request is 401 and an unknown route is 404", async () => {
    const transport = createMockTransport(fast);
    expect((await transport({ method: "GET", path: "/admin/rules" })).status).toBe(401);
    const unknown = await transport({ method: "GET", path: "/admin/unknown" });
    expect(unknown.status).toBe(404);
    expect(unknown.body).toEqual(error404);
    // Reading the session needs one (401 here), and the other methods are not part of the API.
    expect((await transport({ method: "GET", path: "/admin/session" })).status).toBe(401);
    expect((await transport({ method: "PUT" as never, path: "/admin/session" })).status).toBe(404);
  });
});
