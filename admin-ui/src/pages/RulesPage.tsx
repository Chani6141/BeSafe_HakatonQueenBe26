import { useCallback } from "react";
import type { AdminRule } from "@besafe/shared";
import { useApiClient } from "../api";
import { PageHeader } from "../components/dashboard/PageHeader";
import { Keywords } from "../components/Keywords";
import { ReadOnlySwitch } from "../components/ReadOnlySwitch";
import { SeverityPill } from "../components/SeverityPill";
import { AsyncView } from "../components/states/AsyncView";
import { useApiResource } from "../hooks/useApiResource";
import { useLanguage } from "../i18n/LanguageProvider";
import "./RulesPage.css";

/** Read-only list of the rules (ADM-2, first part): category, severity and active status. */
export function RulesPage() {
  const { t } = useLanguage();
  const client = useApiClient();
  const load = useCallback(() => client.listRules(), [client]);
  const resource = useApiResource(load);

  const subtitle =
    resource.status === "success" && resource.data.items.length > 0
      ? t.rules.count(resource.data.items.length, resource.data.items.filter((rule) => rule.active).length)
      : undefined;

  return (
    <>
      <PageHeader title={t.rules.title} subtitle={subtitle} />
      <AsyncView
        resource={resource}
        isEmpty={(data) => data.items.length === 0}
        emptyTitle={t.rules.emptyTitle}
        emptyDescription={t.rules.emptyHint}
      >
        {(data) => <RulesTable rules={data.items} />}
      </AsyncView>
    </>
  );
}

function RulesTable({ rules }: { rules: AdminRule[] }) {
  const { t } = useLanguage();
  const { columns } = t.rules;
  return (
    <div className="rules-card">
      <table className="rules-table" aria-label={t.rules.tableLabel}>
        <thead>
          <tr>
            <th scope="col">{columns.rule}</th>
            <th scope="col">{columns.category}</th>
            <th scope="col">{columns.severity}</th>
            <th scope="col">{columns.keywords}</th>
            <th scope="col">{columns.status}</th>
          </tr>
        </thead>
        <tbody>
          {rules.map((rule) => (
            <tr key={rule.ruleId} className={rule.active ? undefined : "rules-table__row--off"}>
              <td>
                <code dir="ltr" className="rules-table__id">
                  {rule.ruleId}
                </code>
              </td>
              <td className="rules-table__category">{t.categories[rule.category]}</td>
              <td>
                <SeverityPill severity={rule.severity} category={rule.category} />
              </td>
              <td>
                <Keywords patterns={rule.patternsByLanguage} />
              </td>
              <td>
                {/* Shown as the design's switch but disabled: toggling a rule is the follow-up task. */}
                <div className="rules-status">
                  <ReadOnlySwitch checked={rule.active} label={t.rules.statusLabel(rule.ruleId)} />
                  <span className={`rules-status__label rules-status__label--${rule.active ? "on" : "off"}`}>
                    {rule.active ? t.rules.on : t.rules.off}
                  </span>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
