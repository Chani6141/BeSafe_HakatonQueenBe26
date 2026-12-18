import { EmptyState } from "../components/states/EmptyState";
import { PageHeader } from "../components/dashboard/PageHeader";
import { useLanguage } from "../i18n/LanguageProvider";

/** Reports and Statistics are built in the follow-up task; this keeps their tabs reachable. */
export function PlaceholderPage({ page }: { page: "reports" | "statistics" }) {
  const { t } = useLanguage();
  return (
    <>
      <PageHeader title={t.placeholder[page]} />
      <EmptyState title={t.placeholder.body} />
    </>
  );
}
