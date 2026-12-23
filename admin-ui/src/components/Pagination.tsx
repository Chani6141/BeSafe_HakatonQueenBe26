import { pageCount, pageWindow } from "../pagination";
import { useLanguage } from "../i18n/LanguageProvider";
import "./Pagination.css";

/**
 * The footer under a list: "Showing 1–10 of 44" and, when there is more than one page, Previous, the
 * page numbers and Next. The caller owns the page (0-based) and the wording of the summary, so the same
 * component serves the Rules list (paged in the browser) and Reports (paged by the server).
 */
export function Pagination({
  page,
  total,
  summary,
  onPage,
}: {
  page: number;
  total: number;
  /** The localized "Showing 1–10 of 44 …" text. */
  summary: string;
  onPage: (page: number) => void;
}) {
  const { t } = useLanguage();
  const pages = pageCount(total);
  return (
    <div className="pagination">
      <p className="pagination__summary" aria-live="polite">
        {summary}
      </p>
      {pages > 1 && (
        <nav className="pagination__nav" aria-label={t.pagination.pagesLabel}>
          <button type="button" className="pagination__button" disabled={page <= 0} onClick={() => onPage(page - 1)}>
            {t.pagination.previous}
          </button>
          {pageWindow(page, pages).map((entry, index) =>
            entry === null ? (
              <span key={`gap-${index}`} className="pagination__gap" aria-hidden="true">
                …
              </span>
            ) : (
              <button
                key={entry}
                type="button"
                className="pagination__button pagination__button--number"
                aria-label={t.pagination.page(entry + 1)}
                aria-current={entry === page ? "page" : undefined}
                onClick={() => onPage(entry)}
              >
                {entry + 1}
              </button>
            ),
          )}
          <button type="button" className="pagination__button" disabled={page >= pages - 1} onClick={() => onPage(page + 1)}>
            {t.pagination.next}
          </button>
        </nav>
      )}
    </div>
  );
}
