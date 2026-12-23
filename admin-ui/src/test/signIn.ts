import { screen } from "@testing-library/react";
import type userEvent from "@testing-library/user-event";
import { MOCK_PASSWORD } from "../api";

/**
 * Signs in through the real sign-in screen (EN or HE), the way a person would. The screen appears once
 * the app has found out there is no session to restore, so it waits for the field first.
 */
export async function signInThroughUi(user: ReturnType<typeof userEvent.setup>, language: "en" | "he" = "en") {
  await user.type(await screen.findByLabelText(language === "en" ? "Password" : "סיסמה", { selector: "input" }), MOCK_PASSWORD);
  await user.click(await screen.findByRole("button", { name: language === "en" ? "Sign in" : "כניסה" }));
}
