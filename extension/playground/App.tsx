import { useEffect, useMemo, useRef, useState } from "react";
import type { Language } from "../src/ui/contract/types";
import { CLIPBOARD_MODES, setClipboardMode, useClipboardMode, type ClipboardMode } from "./clipboardSim";
import { ComposerDemo } from "./ComposerDemo";
import { ContractInspector } from "./ContractInspector";
import { fixtureFor, type FixtureId } from "./fixtures";
import { mountInShadow } from "../src/ui/shadow/mountInShadow";
import inspectorCss from "./inspector.css?inline";
import { configureSupportResources } from "../src/ui/support/supportResources";
import { SIM_MODES, resetSimCalls, setSimMode, useSimState, type SimMode } from "./reportSim";
import { useBadge } from "./useBadge";

/** The four badge variants of the design, each rendered by the production renderBadge. */
const GALLERY: { id: FixtureId; title: string; alreadyReported?: boolean; testId?: string }[] = [
  { id: "low", title: "Low · circle with i" },
  { id: "medium", title: "Medium · triangle with !" },
  { id: "high", title: "High · octagon with !" },
  { id: "multi", title: "3 rules matched · Show all (3)" },
  { id: "medium", title: "Already reported (button starts reported)", alreadyReported: true, testId: "reported" },
  { id: "selfHarm", title: "self_harm · heart, opens the support card" },
  { id: "official", title: "Official mock · rule_12 (docs/mocks/rules.response.json)" },
];

function GalleryItem({ id, title, language, enabled, alreadyReported, testId }: {
  id: FixtureId;
  title: string;
  language: Language;
  enabled: boolean;
  alreadyReported?: boolean;
  testId?: string;
}) {
  const slot = useRef<HTMLDivElement>(null);
  const result = useMemo(() => fixtureFor(id, language), [id, language]);
  useBadge(slot, result, enabled, { alreadyReported });
  return (
    <div className="pg-card" data-testid={`gallery-${testId ?? id}`}>
      <div ref={slot} className="pg-card-slot" />
      <div className="pg-card-title">{title}</div>
    </div>
  );
}

/** Temporary developer panel from Stage 3, mounted in its own Shadow DOM. */
function useInspector(slot: React.RefObject<HTMLElement | null>, language: Language, enabled: boolean) {
  useEffect(() => {
    if (!enabled || !slot.current) return;
    const mount = mountInShadow(slot.current, <ContractInspector language={language} />, {
      language,
      extraCss: [inspectorCss],
    });
    return () => mount.unmount();
  }, [slot, language, enabled]);
}

export function App() {
  const [language, setLanguage] = useState<Language>("en");
  const [hostile, setHostile] = useState(false);
  const [mounted, setMounted] = useState(true);
  const [saharPreview, setSaharPreview] = useState(false);

  // Instagram-like containers. renderBadge appends ONE <warnly-ui> as the last child of each.
  const postSlot = useRef<HTMLSpanElement>(null);
  const commentMeta = useRef<HTMLDivElement>(null);
  const dmRow = useRef<HTMLDivElement>(null);
  const scrollRow = useRef<HTMLDivElement>(null);
  const inspectorSlot = useRef<HTMLDivElement>(null);
  const sim = useSimState();
  const clipboardMode = useClipboardMode();

  const medium = useMemo(() => fixtureFor("medium", language), [language]);
  const high = useMemo(() => fixtureFor("high", language), [language]);
  useBadge(postSlot, medium, mounted);
  useBadge(commentMeta, medium, mounted);
  useBadge(dmRow, high, mounted);
  useBadge(scrollRow, medium, mounted);
  useInspector(inspectorSlot, language, mounted);

  return (
    <>
      <header className="pg-toolbar">
        <h1>Warnly UI Playground</h1>
        <fieldset>
          <legend>Language</legend>
          <button type="button" aria-pressed={language === "en"} onClick={() => setLanguage("en")}>
            English
          </button>
          <button type="button" aria-pressed={language === "he"} onClick={() => setLanguage("he")}>
            עברית
          </button>
        </fieldset>
        <fieldset>
          <legend>Warnly</legend>
          <button type="button" aria-pressed={mounted} onClick={() => setMounted((m) => !m)}>
            {mounted ? "Mounted (click to unmount)" : "Unmounted (click to mount)"}
          </button>
        </fieldset>
        <fieldset>
          <legend>Simulated report result</legend>
          <select
            aria-label="Simulated report result"
            value={sim.mode}
            onChange={(e) => setSimMode(e.target.value as SimMode)}
          >
            {SIM_MODES.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>{" "}
          <span data-testid="sim-calls">reports requested: {sim.calls}</span>{" "}
          <span data-testid="sim-last" dir="ltr">last response: {sim.last ?? "-"}</span>{" "}
          <button type="button" onClick={resetSimCalls}>
            reset count
          </button>
        </fieldset>
        <fieldset>
          <legend>Simulated clipboard</legend>
          <select
            aria-label="Simulated clipboard"
            value={clipboardMode}
            onChange={(e) => setClipboardMode(e.target.value as ClipboardMode)}
          >
            {CLIPBOARD_MODES.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </fieldset>
        <label title="SAHAR's link is not confirmed (T15), so the real card hides SAHAR. This preview uses a clearly fake placeholder link to show the full design.">
          <input
            type="checkbox"
            checked={saharPreview}
            onChange={(e) => {
              setSaharPreview(e.target.checked);
              configureSupportResources(
                e.target.checked ? { sahar: { href: "https://sahar.invalid/placeholder-not-a-real-link" } } : undefined,
              );
              // Remount so every card reads the new resources.
              setMounted(false);
              setTimeout(() => setMounted(true), 0);
            }}
          />{" "}
          SAHAR preview (fake link)
        </label>
        <label>
          <input type="checkbox" checked={hostile} onChange={(e) => setHostile(e.target.checked)} />{" "}
          Hostile Instagram CSS
        </label>
      </header>

      <main className={`pg-layout${hostile ? " hostile" : ""}`} data-testid="page">
        <section className="pg-panel">
          <h2>Severity badges (production component, via renderBadge)</h2>
          <div className="pg-gallery" data-testid="gallery">
            {GALLERY.map((item) => (
              <GalleryItem key={item.testId ?? item.id} {...item} language={language} enabled={mounted} />
            ))}
          </div>
        </section>

        <section className="pg-panel">
          <h2>Placement in a fake Instagram (host page)</h2>
          <div className="ig-mock" data-testid="ig-mock">
            <div className="ig-post" data-testid="ig-post">
              <div className="ig-post-head">
                <div className="ig-avatar" />
                <strong className="ig-username">noa.levin_</strong>
              </div>
              <div className="ig-post-image" />
              <div className="ig-actions" data-testid="ig-actions">
                <div className="ig-actions-left">
                  <span className="ig-icon">♡ 2</span>
                  <span className="ig-icon">💬</span>
                  <span className="ig-icon">🔁</span>
                  <span className="ig-icon" data-testid="ig-share">✈</span>
                </div>
                {/* Warnly's badge goes in the gap between Share and Save. */}
                <span ref={postSlot} className="ig-badge-gap" data-testid="post-slot" />
                <span className="ig-icon" data-testid="ig-save">🔖</span>
              </div>
              <div className="ig-caption">
                <strong className="ig-username">noa.levin_</strong>{" "}
                <span className="ig-comment-text">with that body you really shouldn&apos;t post swimsuit pics.</span>
              </div>
            </div>

            <div className="ig-comment">
              <div className="ig-avatar" />
              <div className="ig-text">
                <div>
                  <strong className="ig-username">yoav_r12</strong>
                  <span className="ig-comment-text">so fun, looks perfect</span>
                </div>
                <div className="ig-meta">
                  <span>5h</span>
                  <span>2 likes</span>
                  <span>Reply</span>
                </div>
              </div>
            </div>
            <div className="ig-comment">
              <div className="ig-avatar" />
              <div className="ig-text">
                <div>
                  <strong className="ig-username">dan.k.04</strong>
                  <span className="ig-comment-text">you&apos;re such an idiot, nobody wants you here</span>
                </div>
                {/* renderBadge appends the badge as the last child of this meta row. */}
                <div ref={commentMeta} className="ig-meta" data-testid="flagged-meta">
                  <span>4h</span>
                  <span>3 likes</span>
                  <span>Reply</span>
                </div>
              </div>
            </div>

            {/* A clipping, transformed scroller, like Instagram's feed containers: the popover
                must not be clipped by it or positioned relative to it. */}
            <div className="ig-scroller" data-testid="ig-scroller">
              <div className="ig-scroller-pad">scrollable area, 140px high</div>
              <div ref={scrollRow} className="ig-meta" data-testid="scroll-meta">
                <span>1h</span>
                <span>Reply</span>
              </div>
              <div className="ig-scroller-pad">more content below</div>
            </div>

            <div className="ig-dm">
              <div ref={dmRow} className="ig-dm-row" data-testid="dm-row">
                <div className="ig-bubble">don&apos;t tell anyone</div>
              </div>
              <div className="ig-dm-row">
                <div className="ig-bubble">it&apos;s just between us</div>
              </div>
            </div>
          </div>
        </section>

        <section className="pg-panel pg-wide">
          <h2>DM composer warning (production component, via renderComposerWarning)</h2>
          <ComposerDemo language={language} enabled={mounted} />
        </section>

        <section className="pg-panel pg-wide">
          <h2>Contract, fixtures and strings (temporary developer panel)</h2>
          <div ref={inspectorSlot} data-testid="inspector-slot" />
        </section>
      </main>
    </>
  );
}
