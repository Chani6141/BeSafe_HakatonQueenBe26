import { useId, useState } from "react";
import type { AdminRule } from "@besafe/shared";
import type { DraftIssue, RuleDraft } from "../../editor/ruleDraft";
import { testSample, type KeywordHit, type TestOutcome } from "../../matcher/testRule";
import { useLanguage } from "../../i18n/LanguageProvider";
import { CheckIcon, MinusCircleIcon } from "../icons";

type Attempt =
  | { signature: string; kind: "result"; outcome: TestOutcome }
  | { signature: string; kind: "blank" }
  | { signature: string; kind: "invalid" };

function Keywords({ keywords }: { keywords: KeywordHit[] }) {
  return (
    <>
      {keywords.map(({ language, keyword }) => (
        <bdi key={`${language}-${keyword}`} className="ed-word" dir={language === "he" ? "rtl" : "ltr"} lang={language}>
          {keyword}
        </bdi>
      ))}
    </>
  );
}

/**
 * The editor's local test box. The sentence is tested in the browser, with the T06 matcher, against
 * the active rules and the unsaved draft. The sentence lives only in this component's state: it is
 * never sent, saved or logged, and no API call is made. A result is shown only while the sentence
 * and the draft are exactly what was tested; any change hides it until Test is pressed again.
 */
export function TestBox({ ruleId, draft, issues, rules }: { ruleId: string; draft: RuleDraft; issues: DraftIssue[]; rules: readonly AdminRule[] }) {
  const { t } = useLanguage();
  const id = useId();
  const [text, setText] = useState("");
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const signature = JSON.stringify([text, draft, ruleId]);
  const current = attempt?.signature === signature ? attempt : null;
  const stale = attempt !== null && current === null;
  const box = t.editor.testBox;

  function run() {
    if (text.trim() === "") setAttempt({ signature, kind: "blank" });
    else if (issues.length > 0) setAttempt({ signature, kind: "invalid" });
    else setAttempt({ signature, kind: "result", outcome: testSample(text, rules, ruleId, draft) });
  }

  return (
    <section className="ed-card ed-card--test" aria-labelledby={`${id}-title`}>
      <h2 className="ed-card__title" id={`${id}-title`}>
        {box.title}
      </h2>
      <p className="ed-hint">{box.hint}</p>
      <label className="visually-hidden" htmlFor={`${id}-sample`}>
        {box.sampleLabel}
      </label>
      <textarea id={`${id}-sample`} className="ed-input ed-textarea" value={text} onChange={(event) => setText(event.target.value)} />
      <div>
        <button type="button" className="ed-button ed-button--secondary" onClick={run}>
          {box.run}
        </button>
      </div>
      <div className="ed-result-slot" role="status">
        {stale && <p className="ed-hint">{box.stale}</p>}
        {current?.kind === "blank" && <p className="ed-hint">{box.blank}</p>}
        {current?.kind === "invalid" && <p className="ed-error">{box.invalid}</p>}
        {current?.kind === "result" && <Result outcome={current.outcome} />}
      </div>
    </section>
  );
}

function Result({ outcome }: { outcome: TestOutcome }) {
  const { t } = useLanguage();
  const box = t.editor.testBox;
  const edited = outcome.hits.find((hit) => hit.ruleId === outcome.editedRuleId);
  const others = outcome.hits.filter((hit) => hit.ruleId !== outcome.editedRuleId);

  if (!outcome.matched) {
    return (
      <div className="ed-result ed-result--none">
        <p className="ed-result__title">
          <MinusCircleIcon />
          {box.noMatch}
        </p>
        <p>{box.noMatchDetail(outcome.testedRuleCount)}</p>
        {!outcome.editedRuleTested && <p className="ed-hint">{box.editedOff}</p>}
      </div>
    );
  }
  return (
    <div className="ed-result ed-result--match">
      <p className="ed-result__title">
        <CheckIcon />
        {box.match}
      </p>
      <p>{box.language(t.editor.languageName[outcome.language])}</p>
      {outcome.editedRuleTested ? (
        <p>
          <strong>{edited ? box.editedMatched : box.editedNotMatched}</strong>
          {edited && edited.keywords.length > 0 && (
            <>
              {" · "}
              {box.words} <Keywords keywords={edited.keywords} />
            </>
          )}
        </p>
      ) : (
        <p className="ed-hint">{box.editedOff}</p>
      )}
      {others.length > 0 && (
        <>
          <p>
            <strong>{box.others}</strong>
          </p>
          <ul className="ed-result__rules">
            {others.map((hit) => (
              <li key={hit.ruleId}>
                <code dir="ltr">{hit.ruleId}</code> {t.categories[hit.category]}
                {hit.keywords.length > 0 && (
                  <>
                    {" · "}
                    {box.words} <Keywords keywords={hit.keywords} />
                  </>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
