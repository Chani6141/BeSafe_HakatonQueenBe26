/** Languages supported by the MVP. Hebrew is right-to-left, English left-to-right. */
export type UiLanguage = "he" | "en";

export function dirFor(language: UiLanguage): "rtl" | "ltr" {
  return language === "he" ? "rtl" : "ltr";
}
