import { useRef, type ReactNode } from "react";
import { ApiError } from "../../api";
import { useLanguage } from "../../i18n/LanguageProvider";
import type { AsyncResource } from "../../hooks/useAsync";
import { EmptyState } from "./EmptyState";
import { ErrorState } from "./ErrorState";
import { LoadingState } from "./LoadingState";

type AsyncViewProps<T> = {
  resource: AsyncResource<T>;
  /** When it returns true for the loaded data, the empty state is shown instead of `children`. */
  isEmpty?: (data: T) => boolean;
  emptyTitle?: string;
  emptyDescription?: ReactNode;
  /** Optional button under the empty message (for example "Clear filters"). */
  emptyAction?: ReactNode;
  children: (data: T) => ReactNode;
};

/**
 * The one place every screen decides between loading, error (with retry), empty and data, so all
 * screens look and behave the same. Screens only supply how to render the data.
 */
export function AsyncView<T>({ resource, isEmpty, emptyTitle, emptyDescription, emptyAction, children }: AsyncViewProps<T>) {
  const { t } = useLanguage();
  // After the user presses Retry, the next loading state takes focus (see LoadingState).
  const retried = useRef(false);

  if (resource.status === "loading") {
    return <LoadingState focusOnMount={retried.current} />;
  }
  if (resource.status === "error") {
    const network = resource.error instanceof ApiError && resource.error.code === "NETWORK";
    return (
      <ErrorState
        message={network ? t.states.errorNetwork : t.states.errorGeneric}
        onRetry={() => {
          retried.current = true;
          resource.reload();
        }}
      />
    );
  }
  retried.current = false;
  if (isEmpty?.(resource.data)) {
    return <EmptyState title={emptyTitle} description={emptyDescription} action={emptyAction} />;
  }
  return <>{children(resource.data)}</>;
}
