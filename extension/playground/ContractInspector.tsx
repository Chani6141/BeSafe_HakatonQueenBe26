import { useState } from "react";
import { toBadgeViewModel, toComposerViewModel } from "../src/ui/contract/adapters";
import type { Language } from "../src/ui/contract/types";
import { getMessages } from "../src/ui/i18n/messages";
import { FIXTURE_IDS, fixtureFor, type FixtureId } from "./fixtures";

/**
 * TEMPORARY developer panel (Stage 3). It is not a product component: it shows that the
 * temporary contract, the adapters, the fixtures and the i18n strings are wired together,
 * and that Rubik renders both Latin and Hebrew inside the Shadow DOM.
 * Stage 4 onwards replaces the visible parts with the real components.
 */
export function ContractInspector({ language }: { language: Language }) {
  const [fixtureId, setFixtureId] = useState<FixtureId>("multi");
  const messages = getMessages(language);
  const result = fixtureFor(fixtureId, language);

  return (
    <div className="inspector" data-testid="inspector">
      <h3>Fonts (Rubik, bundled)</h3>
      <div className="font-sample" data-testid="font-sample">
        {[400, 500, 600, 700].map((weight) => (
          <p key={weight} style={{ fontWeight: weight }}>
            {weight} · Warnly Hamburgefonstiv · אזהרה חמורה, דיווח לצוות
          </p>
        ))}
      </div>

      <h3>Strings ({language})</h3>
      <ul data-testid="strings">
        <li>{messages.severity.low.label}</li>
        <li>{messages.severity.medium.label}</li>
        <li>{messages.severity.high.label}</li>
        <li>{messages.support.badgeLabel}</li>
        <li>{messages.popover.showAll(3)}</li>
        <li>{messages.report.default}</li>
        <li>{messages.report.pending}</li>
        <li>{messages.report.alreadyReported}</li>
        <li>{messages.snackbar.success}</li>
      </ul>

      <h3>Fixture → adapter output</h3>
      <label>
        Scenario{" "}
        <select
          value={fixtureId}
          onChange={(event) => setFixtureId(event.target.value as FixtureId)}
          data-testid="fixture-select"
        >
          {FIXTURE_IDS.map((id) => (
            <option key={id} value={id}>
              {id}
            </option>
          ))}
        </select>
      </label>
      <h4>MatchResult</h4>
      <pre dir="ltr">{JSON.stringify(result, null, 1)}</pre>
      <h4>Badge view model</h4>
      <pre dir="ltr" data-testid="badge-vm">
        {JSON.stringify(toBadgeViewModel(result), null, 1)}
      </pre>
      <h4>Composer view model</h4>
      <pre dir="ltr" data-testid="composer-vm">
        {JSON.stringify(toComposerViewModel(result), null, 1)}
      </pre>
    </div>
  );
}
