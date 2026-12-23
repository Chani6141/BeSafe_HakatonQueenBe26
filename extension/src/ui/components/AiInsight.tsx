import { useRef } from "react";
import type { Language } from "../contract/types";
import { getMessages } from "../i18n/messages";
import type { AiState } from "../ai/useAiAnalysis";
import { SpinnerIcon } from "./icons";
import mascotSrc from "../assets/AgentAI_Icon.png?inline";

export interface AiInsightProps {
  state: AiState;
  primaryExplanation: string;
  language: Language;
  onRetry: () => void;
}

/** The "Warnly AI" block of the explanation popover: success, loading or unavailable. */
export function AiInsight({ state, primaryExplanation, language, onRetry }: AiInsightProps) {
  const ref = useRef<HTMLDivElement>(null);
  if (state.kind === "hidden" || state.kind === "support") return null;
  const repeated = state.kind === "ready" && state.explanation.trim() === primaryExplanation.trim();
  if (state.kind === "ready" && repeated && !state.whatToDo) return null;
  const t = getMessages(language).ai;
  const loading = state.kind === "loading";
  const unavailable = state.kind === "unavailable";

  return (
    <div
      ref={ref}
      className={`ai ai--${state.kind}`}
      role="region"
      aria-label={t.regionLabel}
      aria-busy={loading || undefined}
      tabIndex={-1}
    >
      <div className="ai__head">
        <img className="ai__mascot" src={mascotSrc} alt="" width={44} height={44} draggable={false} />
        <div className="ai__titles">
          <div className="ai__title" dir="ltr">
            {t.title}
          </div>
          {state.kind === "ready" && <div className="ai__subtitle">{t.subtitle}</div>}
        </div>
      </div>

      <div role="status" aria-live="polite">
        {loading && (
          <div className="ai__checking">
            <SpinnerIcon size={14} className="ai__spinner" />
            <span>{t.checking}</span>
          </div>
        )}
      </div>

      {loading && (
        <div className="ai__skeleton" aria-hidden="true">
          <span />
          <span />
        </div>
      )}

      {state.kind === "ready" && (
        <div className="ai__text">
          {!repeated && <p dir="auto">{state.explanation}</p>}
          {state.whatToDo && <p dir="auto">{state.whatToDo}</p>}
        </div>
      )}

      {unavailable && (
        <>
          <p className="ai__text">{t.unavailable}</p>
          <button
            type="button"
            className="ai__retry"
            onClick={() => {
              ref.current?.focus({ preventScroll: true }); // the button is about to go away
              onRetry();
            }}
          >
            {t.tryAgain}
          </button>
        </>
      )}
    </div>
  );
}
