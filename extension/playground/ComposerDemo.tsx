import { useMemo, useRef, useState } from "react";
import type { Language } from "../src/ui/contract/types";
import { fixtureFor, type FixtureId } from "./fixtures";
import { OFFICIAL_SAMPLE_TEXT } from "./officialMocks";
import { useComposerWarning } from "./useComposerWarning";

type Kind = "low" | "medium" | "high" | "selfHarm" | "mixedSelfHarm" | "official";

const DRAFTS: Record<Language, Record<Kind, string>> = {
  en: {
    low: "that was a bit dumb of you",
    medium: "you're so stupid, don't talk to me again",
    high: "i will find you and make you regret it",
    selfHarm: "i don't want to be here anymore",
    mixedSelfHarm: "i will find you, and honestly i don't want to be here anymore",
    official: OFFICIAL_SAMPLE_TEXT.en, // docs/mocks/report.without-event.request.json
  },
  he: {
    low: "זה היה די מטופש מצידך",
    medium: "את ממש מטומטמת, אל תדברי איתי יותר",
    high: "אני אמצא אותך ואגרום לך להצטער",
    selfHarm: "אני לא רוצה להיות כאן יותר",
    mixedSelfHarm: "אני אמצא אותך, ובכנות אני לא רוצה להיות כאן יותר",
    official: OFFICIAL_SAMPLE_TEXT.he, // docs/mocks/report.request.json
  },
};

const CAPTIONS: Record<Kind, string> = {
  low: "Low · collapsed, 'See suggestions' opens it",
  medium: "Medium · open",
  high: "High · open, red border around the warning",
  selfHarm: "self_harm · the support card instead of a warning, no rewrites",
  mixedSelfHarm: "self_harm + threats (high) · the support card still wins, one card only",
  official: "Official mock · rule_12 from docs/mocks/rules.response.json, text from the official report requests",
};

/**
 * One fake DM thread as in the design: messages, the warning container just above the message
 * box, then the box and Send. Everything outside the slot is stand-in Instagram markup: the
 * warning is the production `renderComposerWarning`, appended to the slot.
 */
function DmFrame({ kind, language, enabled }: { kind: Kind; language: Language; enabled: boolean }) {
  const slot = useRef<HTMLDivElement>(null);
  const result = useMemo(() => fixtureFor(kind satisfies FixtureId, language), [kind, language]);
  const [copied, setCopied] = useState<string[]>([]);
  const [dismissals, setDismissals] = useState(0);
  const [sent, setSent] = useState(0);
  const [draft, setDraft] = useState(DRAFTS[language][kind]);
  const [version, setVersion] = useState(0);
  // The draft belongs to the language: switching language loads the matching sample text.
  const lastLanguage = useRef(language);
  if (lastLanguage.current !== language) {
    lastLanguage.current = language;
    setDraft(DRAFTS[language][kind]);
  }
  // "Typing" re-checks the draft: a new result object, which also brings back a dismissed warning.
  const checked = useMemo(() => ({ ...result }), [result, version]);
  useComposerWarning(slot, checked, enabled, {
    onCopy: (value) => setCopied((all) => [...all, value]),
    onDismiss: () => setDismissals((n) => n + 1),
  });

  return (
    <div className="pg-card pg-dm" data-testid={`composer-${kind}`}>
      <div className="ig-dmbox">
        <div className="ig-dmbox-head">maya.k_07</div>
        <div className="ig-dmbox-thread">
          <div className="ig-bubble">{language === "he" ? "ראית מה כתבו עליך בקבוצה?" : "Did you see what they wrote about you in the group?"}</div>
          <div className="ig-bubble ig-bubble-mine">{language === "he" ? "כן ראיתי" : "yeah I saw"}</div>
        </div>
        {/* T11 picks this container: just above the message box. */}
        <div ref={slot} className="ig-dmbox-slot" data-testid={`composer-slot-${kind}`} />
        <div className="ig-dmbox-input">
          <input
            aria-label="Message"
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              setVersion((v) => v + 1);
            }}
          />
          <button type="button" onClick={() => setSent((n) => n + 1)}>
            {language === "he" ? "שליחה" : "Send"}
          </button>
        </div>
      </div>
      <div className="pg-card-title">{CAPTIONS[kind]}</div>
      <div className="pg-card-log" data-testid={`composer-log-${kind}`}>
        copied: {copied.length ? copied.map((c) => `"${c}"`).join(", ") : "-"} · dismissed: {dismissals} · sent: {sent}
      </div>
    </div>
  );
}

export function ComposerDemo({ language, enabled }: { language: Language; enabled: boolean }) {
  return (
    <div className="pg-composer-grid" data-testid="composer-gallery">
      {(["low", "medium", "high", "selfHarm", "mixedSelfHarm", "official"] as const).map((kind) => (
        <DmFrame key={kind} kind={kind} language={language} enabled={enabled} />
      ))}
    </div>
  );
}
