import { detectLanguage } from "../../../packages/rule-engine/src/rule-engine";
import { withoutMentions } from "./pageTexts";

describe("withoutMentions", () => {
  it("takes the @username off a reply, so a Hebrew reply stays Hebrew", () => {
    const reply = "@besafe_demo_account_2 אתה טיפש";
    expect(detectLanguage(reply)).toBe("en");
    expect(withoutMentions(reply)).toBe("אתה טיפש");
    expect(detectLanguage(withoutMentions(reply))).toBe("he");
  });

  it("takes off a username in the middle too, and keeps the rest of the text as it is", () => {
    expect(withoutMentions("you are so dumb @some.user really")).toBe("you are so dumb really");
  });

  it("keeps an email address, which is not a username", () => {
    expect(withoutMentions("write to me at dana@example.com")).toBe("write to me at dana@example.com");
  });

  it("keeps line breaks", () => {
    expect(withoutMentions("@dana first line\nsecond line")).toBe("first line\nsecond line");
  });

  it("text with no username does not change", () => {
    expect(withoutMentions("איזה נוף מהמם!")).toBe("איזה נוף מהמם!");
  });
});
