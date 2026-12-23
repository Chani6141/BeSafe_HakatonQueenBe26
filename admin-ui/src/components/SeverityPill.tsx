import type { Category, Severity } from "@besafe/shared";
import { useLanguage } from "../i18n/LanguageProvider";
import { SeverityHighIcon, SeverityLowIcon, SeverityMediumIcon, SupportHeartIcon } from "./icons";
import "./SeverityPill.css";

const ICONS = { low: SeverityLowIcon, medium: SeverityMediumIcon, high: SeverityHighIcon } as const;

/**
 * The severity label always comes from the rule's own `severity`, never from its category.
 * Self-harm rules keep their real severity and add the design's "· support" tag and purple
 * treatment (the support card, as in the extension): "High · support".
 */
export function SeverityPill({ severity, category }: { severity: Severity; category?: Category }) {
  const { t } = useLanguage();
  const support = category === "self_harm";
  const Icon = support ? SupportHeartIcon : ICONS[severity];
  return (
    <span className={`severity-pill severity-pill--${support ? "support" : severity}`}>
      <Icon />
      {t.severity[severity]}
      {support && ` · ${t.severity.support}`}
    </span>
  );
}
