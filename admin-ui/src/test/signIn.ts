import { screen } from "@testing-library/react";
import type userEvent from "@testing-library/user-event";
import { MOCK_PASSWORD } from "../api";

/** Signs in through the real sign-in screen (EN or HE), the way a person would. */
export async function signInThroughUi(user: ReturnType<typeof userEvent.setup>, language: "en" | "he" = "en") {
  await user.type(screen.getByLabelText(language === "en" ? "Password" : "סיסמה", { selector: "input" }), MOCK_PASSWORD);
  await user.click(screen.getByRole("button", { name: language === "en" ? "Sign in" : "כניסה" }));
}
