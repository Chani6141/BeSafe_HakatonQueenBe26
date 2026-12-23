import { AdminLoginRequestSchema, AdminRulesResponseSchema } from "@besafe/shared";
import officialRules from "../../docs/mocks/admin.rules.response.json";
import tokensCss from "./styles/tokens.css?raw";

describe("scaffold", () => {
  it("resolves @besafe/shared at runtime and validates a login body", () => {
    expect(AdminLoginRequestSchema.safeParse({ password: "warnly-demo" }).success).toBe(true);
    expect(AdminLoginRequestSchema.safeParse({ password: "   " }).success).toBe(false);
  });

  it("validates the official rules mock with the shared schema", () => {
    expect(AdminRulesResponseSchema.safeParse(officialRules).success).toBe(true);
  });

  it("defines the design tokens", () => {
    expect(tokensCss).toContain("--a-primary: #3e1158");
  });
});
