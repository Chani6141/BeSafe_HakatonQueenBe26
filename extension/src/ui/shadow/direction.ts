import type { Language } from "@besafe/shared";

/** Hebrew is right-to-left, English left-to-right. `Language` is the official type (he | en). */
export function dirFor(language: Language): "rtl" | "ltr" {
  return language === "he" ? "rtl" : "ltr";
}
