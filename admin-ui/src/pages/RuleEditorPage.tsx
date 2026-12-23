import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import { AdminRuleUpdateSchema, CategorySchema, type AdminRule, type Language } from "@besafe/shared";
import { useApiClient } from "../api";
import { PageHeader } from "../components/dashboard/PageHeader";
import { RewriteList } from "../components/editor/RewriteList";
import { SeverityPicker } from "../components/editor/SeverityPicker";
import { TagField } from "../components/editor/TagField";
import { Segments } from "../components/editor/Segments";
import { TestBox } from "../components/editor/TestBox";
import { AlertCircleIcon } from "../components/icons";
import { AsyncView } from "../components/states/AsyncView";
import { ToggleSwitch } from "../components/ToggleSwitch";
import { LANGUAGES, LIMITS, draftFromRule, draftToUpdate, textLength, validateDraft, type DraftIssue, type RuleDraft } from "../editor/ruleDraft";
import { failureKind, isSessionExpired, type FailureKind } from "../editor/saveFailure";
import { useAuth } from "../auth/AuthProvider";
import { useApiResource } from "../hooks/useApiResource";
import { useLanguage } from "../i18n/LanguageProvider";
import type { Messages } from "../i18n/messages";
import { rulesListPath, rulesPageFromState } from "../pagination";
import "../components/editor/editor.css";

/**
 * The full-page rule editor (design "Edit rule"). It edits an existing rule only: the rule is
 * loaded once, copied into a draft, and the draft is what the fields change. Save sends only the
 * changed fields (PATCH) and keeps the whole draft if it fails.
 */
export function RuleEditorPage() {
  const { t } = useLanguage();
  const { ruleId = "" } = useParams();
  const location = useLocation();
  const client = useApiClient();
  const load = useCallback(() => client.listRules(), [client]);
  const resource = useApiResource(load);
  const rule = resource.status === "success" ? resource.data.items.find((item) => item.ruleId === ruleId) : undefined;

  return (
    <div className="editor-shell">
      <Link to={rulesListPath(rulesPageFromState(location.state))} className="back-link">
        {t.editor.back}
      </Link>
      {!rule && <EditorHeader ruleId={ruleId} />}
      <AsyncView
        resource={resource}
        isEmpty={(data) => !data.items.some((item) => item.ruleId === ruleId)}
        emptyTitle={t.editor.notFoundTitle}
        emptyDescription={t.editor.notFoundHint(ruleId)}
      >
        {(data) => (rule ? <RuleEditor key={rule.ruleId} rule={rule} allRules={data.items} /> : null)}
      </AsyncView>
    </div>
  );
}

function EditorHeader({ ruleId, children }: { ruleId: string; children?: ReactNode }) {
  const { t } = useLanguage();
  return (
    <div className="editor-head">
      <div className="editor-head__title">
        <PageHeader title={t.editor.title} />
        <code dir="ltr" className="editor-head__id">
          {ruleId}
        </code>
      </div>
      {children}
    </div>
  );
}

function describeIssue(t: Messages, issue: DraftIssue): string {
  const e = t.editor;
  switch (issue.kind) {
    case "keywordsMin":
      return e.issues.keywordsMin(e.languageName[issue.language]);
    case "keywordsMax":
      return e.issues.keywordsMax(e.languageName[issue.language], LIMITS.keywordsMax);
    case "keywordEmpty":
      return e.issues.keywordEmpty(e.languageName[issue.language], issue.index + 1);
    case "keywordTooLong":
      return e.issues.keywordTooLong(e.languageName[issue.language], issue.index + 1, LIMITS.keywordLength);
    case "readerEmpty":
      return e.readerLabel(issue.language) + " — " + e.issues.reasonEmpty(e.languageName[issue.language]);
    case "readerTooLong":
      return e.readerLabel(issue.language) + " — " + e.issues.reasonTooLong(e.languageName[issue.language], LIMITS.reasonLength);
    case "reasonEmpty":
      return e.issues.reasonEmpty(e.languageName[issue.language]);
    case "reasonTooLong":
      return e.issues.reasonTooLong(e.languageName[issue.language], LIMITS.reasonLength);
    case "rewritesMax":
      return e.issues.rewritesMax(e.languageName[issue.language], LIMITS.rewritesMax);
    case "rewriteEmpty":
      return e.issues.rewriteEmpty(e.languageName[issue.language], issue.index + 1);
    case "rewriteTooLong":
      return e.issues.rewriteTooLong(e.languageName[issue.language], issue.index + 1, LIMITS.rewriteLength);
    case "selfHarmRewrites":
      return e.issues.selfHarmRewrites;
    case "other":
      return e.issues.other;
  }
}

function RuleEditor({ rule, allRules }: { rule: AdminRule; allRules: AdminRule[] }) {
  const { t } = useLanguage();
  const navigate = useNavigate();
  // The Rules page this editor was opened from, so Save and Cancel go back to the same page of the list.
  const listPath = rulesListPath(rulesPageFromState(useLocation().state));
  const id = useId();
  const client = useApiClient();
  const { expireSession } = useAuth();
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<FailureKind | null>(null);
  const inFlight = useRef(false);
  const saveButton = useRef<HTMLButtonElement>(null);
  // The draft starts as a copy: the loaded rule is never changed by editing.
  const [draft, setDraft] = useState<RuleDraft>(() => draftFromRule(rule));
  const issues = useMemo(() => validateDraft(rule.ruleId, draft), [rule.ruleId, draft]);
  const patch = (changes: Partial<RuleDraft>) => setDraft((current) => ({ ...current, ...changes }));
  const setLanguage = <K extends "keywords" | "reasons" | "readerReasons" | "rewrites">(key: K, language: Language, value: RuleDraft[K][Language]) =>
    setDraft((current) => ({ ...current, [key]: { ...current[key], [language]: value } }));
  const issueFor = (kind: DraftIssue["kind"], language: Language) => {
    const found = issues.find((issue) => issue.kind === kind && "language" in issue && issue.language === language);
    return found ? describeIssue(t, found) : undefined;
  };
  const update = useMemo(() => draftToUpdate(rule, draft), [rule, draft]);
  const changed = Object.keys(update).length > 0;
  const canSave = changed && issues.length === 0 && !saving;
  const selfHarm = draft.category === "self_harm";

  // After a failed save the controls come back; put the focus on Save so a retry is one key away.
  useEffect(() => {
    if (failure) saveButton.current?.focus();
  }, [failure]);

  async function save() {
    if (inFlight.current || !canSave) return; // a second click while a save is running does nothing
    if (!AdminRuleUpdateSchema.safeParse(update).success) {
      setFailure("rejected");
      return;
    }
    inFlight.current = true;
    setSaving(true); // the fields and Cancel are locked while the request is pending
    setFailure(null);
    try {
      await client.updateRule(rule.ruleId, update);
    } catch (error) {
      inFlight.current = false;
      setSaving(false); // controls come back; the draft was never touched, so it is exactly as typed
      if (isSessionExpired(error)) expireSession();
      else setFailure(failureKind(error));
      return;
    }
    // Stored. Leave the editor locked (nothing more to send) and go to the list, which loads fresh
    // rules and shows the "saved" notice; if that load fails it says the rule WAS saved.
    navigate(listPath, { state: { savedRuleId: rule.ruleId } });
  }
  const selfHarmConflict = issues.some((issue) => issue.kind === "selfHarmRewrites");

  return (
    <>
      <EditorHeader ruleId={rule.ruleId}>
        <div className="editor-head__switch">
          <span className={`rules-status__label rules-status__label--${draft.active ? "on" : "off"}`}>{draft.active ? t.rules.on : t.rules.off}</span>
          <ToggleSwitch checked={draft.active} onChange={(active) => patch({ active })} label={t.editor.activeLabel} disabled={saving} />
        </div>
      </EditorHeader>

      <div className="editor__flow">
        <fieldset className="ed-lock" disabled={saving}>
        <section className="ed-card" aria-labelledby={`${id}-details`}>
          <h2 className="ed-card__title" id={`${id}-details`}>
            {t.editor.details}
          </h2>
          <div className="ed-details">
            <div className="ed-field">
              <label className="ed-label" htmlFor={`${id}-category`}>
                {t.editor.category}
              </label>
              <select
                id={`${id}-category`}
                className="ed-input ed-select"
                value={draft.category}
                onChange={(event) => patch({ category: CategorySchema.parse(event.target.value) })}
              >
                {CategorySchema.options.map((category) => (
                  <option key={category} value={category}>
                    {t.categories[category]}
                  </option>
                ))}
              </select>
            </div>
            <SeverityPicker value={draft.severity} onChange={(severity) => patch({ severity })} />
          </div>
        </section>

        <section className="ed-card" aria-labelledby={`${id}-keywords`}>
          <h2 className="ed-card__title" id={`${id}-keywords`}>
            {t.editor.keywords}
          </h2>
          {LANGUAGES.map((language) => (
            <TagField
              key={language}
              language={language}
              keywords={draft.keywords[language]}
              onChange={(keywords) => setLanguage("keywords", language, keywords)}
              error={issueFor("keywordsMin", language) ?? issueFor("keywordsMax", language)}
            />
          ))}
          <p className="ed-hint">
            <Segments parts={t.editor.keywordNotes.both} />
          </p>
        </section>

        {(["reasons", "readerReasons"] as const).map((key) => {
          const reader = key === "readerReasons";
          return (
            <section key={key} className="ed-card" aria-labelledby={`${id}-${key}`}>
              <h2 className="ed-card__title" id={`${id}-${key}`}>
                {reader ? t.editor.readerReason : t.editor.reason}
              </h2>
              <div className="ed-columns">
                {LANGUAGES.map((language) => {
                  const error = reader
                    ? issueFor("readerEmpty", language) ?? issueFor("readerTooLong", language)
                    : issueFor("reasonEmpty", language) ?? issueFor("reasonTooLong", language);
                  const used = textLength(draft[key][language]);
                  return (
                    <div className="ed-field" key={language}>
                      <label className="ed-label" htmlFor={`${id}-${key}-${language}`}>
                        {reader ? t.editor.readerLabel(language) : t.editor.reasonLabel(language)}
                      </label>
                      <textarea
                        id={`${id}-${key}-${language}`}
                        className="ed-input ed-textarea"
                        dir={language === "he" ? "rtl" : "ltr"}
                        lang={language}
                        value={draft[key][language]}
                        aria-invalid={error ? true : undefined}
                        aria-describedby={error ? `${id}-${key}-${language}-error` : undefined}
                        onChange={(event) => setLanguage(key, language, event.target.value)}
                      />
                      <p className={`ed-count${used > LIMITS.reasonLength ? " ed-count--over" : ""}`}><bdi dir="ltr">{t.editor.characters(used, LIMITS.reasonLength)}</bdi></p>
                      {error && (
                        <p className="ed-error" id={`${id}-${key}-${language}-error`}>
                          {error}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}

        <section className="ed-card" aria-labelledby={`${id}-rewrites`}>
          <h2 className="ed-card__title" id={`${id}-rewrites`}>
            {t.editor.rewrites}
          </h2>
          {selfHarm && <p className="ed-hint ed-hint--note">{t.editor.rewritesLocked}</p>}
          {selfHarmConflict && (
            <p className="ed-error" role="status">
              {t.editor.issues.selfHarmRewrites}
            </p>
          )}
          <div className="ed-columns">
            {LANGUAGES.map((language) => (
              <RewriteList
                key={language}
                language={language}
                rewrites={draft.rewrites[language]}
                locked={selfHarm}
                onChange={(rewrites) => setLanguage("rewrites", language, rewrites)}
              />
            ))}
          </div>
        </section>

        </fieldset>

        <TestBox ruleId={rule.ruleId} draft={draft} issues={issues} rules={allRules} />

        <section className="ed-card" aria-label={`${t.editor.save} / ${t.editor.cancel}`}>
          <div className="ed-actions">
            <button ref={saveButton} type="button" className="ed-button ed-button--primary" disabled={!canSave} aria-busy={saving} onClick={() => void save()}>
              {saving ? t.editor.saving : t.editor.save}
            </button>
            <button type="button" className="ed-button ed-button--secondary" disabled={saving} onClick={() => navigate(listPath)}>
              {t.editor.cancel}
            </button>
          </div>
          {!changed && issues.length === 0 && <p className="ed-hint">{t.editor.noChanges}</p>}
          {failure && (
            <p className="ed-banner ed-banner--error" role="alert">
              <AlertCircleIcon />
              {t.editor.saveFailed[failure]}
            </p>
          )}
          {issues.length > 0 && (
            <div className="ed-problems" role="status">
              <p className="ed-problems__title">
                <AlertCircleIcon />
                {t.editor.problemsTitle(issues.length)}
              </p>
              <ul>
                {issues.map((issue) => (
                  <li key={JSON.stringify(issue)}>{describeIssue(t, issue)}</li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>
    </>
  );
}
