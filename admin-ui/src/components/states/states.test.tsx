import { render, renderHook, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { ApiClientProvider, ApiError, createMockApiClient, MOCK_PASSWORD } from "../../api";
import { AuthProvider, useAuth } from "../../auth/AuthProvider";
import { useAsync } from "../../hooks/useAsync";
import { useApiResource } from "../../hooks/useApiResource";
import { LanguageProvider } from "../../i18n/LanguageProvider";
import type { Language } from "../../i18n/messages";
import { AsyncView } from "./AsyncView";
import { EmptyState } from "./EmptyState";
import { ErrorState } from "./ErrorState";
import { LoadingState } from "./LoadingState";

const inLanguage = (ui: ReactNode, language: Language = "en") =>
  render(<LanguageProvider initial={language}>{ui}</LanguageProvider>);

describe("LoadingState", () => {
  it("is announced as a status with visible text", () => {
    inLanguage(<LoadingState />);
    expect(screen.getByRole("status")).toHaveTextContent("Loading…");
  });

  it("renders in Hebrew", () => {
    inLanguage(<LoadingState />, "he");
    expect(screen.getByRole("status")).toHaveTextContent("טוען…");
  });

  it("takes focus only when asked to", () => {
    const { unmount } = inLanguage(<LoadingState />);
    expect(screen.getByRole("status")).not.toHaveFocus();
    unmount();
    inLanguage(<LoadingState focusOnMount />);
    expect(screen.getByRole("status")).toHaveFocus();
  });
});

describe("EmptyState", () => {
  it("shows the default message, and is not an alert", () => {
    inLanguage(<EmptyState />);
    expect(screen.getByText("Nothing here yet.")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows a custom title and description", () => {
    inLanguage(<EmptyState title="No rules" description="Rules will appear here." />);
    expect(screen.getByText("No rules")).toBeInTheDocument();
    expect(screen.getByText("Rules will appear here.")).toBeInTheDocument();
  });

  it("renders in Hebrew", () => {
    inLanguage(<EmptyState />, "he");
    expect(screen.getByText("אין כאן עדיין כלום.")).toBeInTheDocument();
  });
});

describe("ErrorState", () => {
  it("is an alert with a message and a Retry button that calls onRetry", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    inLanguage(<ErrorState onRetry={onRetry} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong while loading. Please try again.");
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("retries from the keyboard", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    inLanguage(<ErrorState onRetry={onRetry} />);
    await user.tab();
    expect(screen.getByRole("button", { name: "Try again" })).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("renders in Hebrew and accepts a custom message", () => {
    inLanguage(<ErrorState message="הודעה מותאמת" onRetry={() => {}} />, "he");
    expect(screen.getByRole("alert")).toHaveTextContent("הודעה מותאמת");
    expect(screen.getByRole("button", { name: "לנסות שוב" })).toBeInTheDocument();
  });
});

function Demo({ load, language = "en" as Language }: { load: () => Promise<string[]>; language?: Language }) {
  // Keep `load` stable across renders, as real screens do with useCallback.
  const [stable] = useState(() => load);
  const resource = useAsync(stable);
  return (
    <LanguageProvider initial={language}>
      <AsyncView resource={resource} isEmpty={(items) => items.length === 0} emptyTitle="No items">
        {(items) => (
          <ul>
            {items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        )}
      </AsyncView>
    </LanguageProvider>
  );
}

describe("AsyncView", () => {
  it("shows loading, then the data", async () => {
    render(<Demo load={() => Promise.resolve(["a", "b"])} />);
    expect(screen.getByRole("status")).toBeInTheDocument();
    expect(await screen.findByText("a")).toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("shows the empty state for an empty result", async () => {
    render(<Demo load={() => Promise.resolve([])} />);
    expect(await screen.findByText("No items")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows the error state and retries until it works, moving focus to the loading state", async () => {
    const user = userEvent.setup();
    const load = vi.fn().mockRejectedValueOnce(new ApiError(500, "INTERNAL_ERROR", "x")).mockResolvedValueOnce(["ok"]);
    render(<Demo load={load} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong while loading");
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("ok")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("moves focus to the loading status right after Retry", async () => {
    const user = userEvent.setup();
    let release!: (items: string[]) => void;
    const load = vi
      .fn()
      .mockRejectedValueOnce(new Error("boom"))
      .mockImplementationOnce(() => new Promise<string[]>((resolve) => (release = resolve)));
    render(<Demo load={load} />);
    await user.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("status")).toHaveFocus();
    release(["done"]);
    expect(await screen.findByText("done")).toBeInTheDocument();
  });

  it("explains a network failure differently from a server failure", async () => {
    render(<Demo load={() => Promise.reject(new ApiError(0, "NETWORK", "The server could not be reached."))} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Can't reach the server");
  });

  it("works in Hebrew", async () => {
    render(<Demo load={() => Promise.reject(new Error("x"))} language="he" />);
    expect(await screen.findByRole("alert")).toHaveTextContent("משהו השתבש בטעינה");
    expect(screen.getByRole("button", { name: "לנסות שוב" })).toBeInTheDocument();
  });
});

describe("useApiResource", () => {
  function Probe({ load }: { load: () => Promise<string> }) {
    const { status } = useAuth();
    const resource = useApiResource(load);
    return (
      <p>
        auth:{status} resource:{resource.status}
      </p>
    );
  }

  async function signedInProbe(load: () => Promise<string>) {
    const client = createMockApiClient({ latencyMs: 0 });
    await client.login(MOCK_PASSWORD);
    function Login() {
      const { login, status } = useAuth();
      return status === "signedIn" ? <Probe load={load} /> : <button onClick={() => void login(MOCK_PASSWORD)}>go</button>;
    }
    const user = userEvent.setup();
    render(
      <LanguageProvider initial="en">
        <ApiClientProvider client={client}>
          <AuthProvider>
            <Login />
          </AuthProvider>
        </ApiClientProvider>
      </LanguageProvider>,
    );
    await user.click(screen.getByRole("button", { name: "go" }));
  }

  it("signs the user out when a protected request returns 401", async () => {
    const stable = () => Promise.reject(new ApiError(401, "UNAUTHENTICATED", "Authentication required."));
    await signedInProbe(stable);
    await waitFor(() => expect(screen.getByRole("button", { name: "go" })).toBeInTheDocument());
  });

  it("keeps the user signed in for other errors (they become the retryable error state)", async () => {
    const stable = () => Promise.reject(new ApiError(500, "INTERNAL_ERROR", "Internal server error."));
    await signedInProbe(stable);
    expect(await screen.findByText(/auth:signedIn resource:error/)).toBeInTheDocument();
  });

  it("requires an AuthProvider", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => renderHook(() => useApiResource(() => Promise.resolve(1)))).toThrow(/AuthProvider/);
    spy.mockRestore();
  });
});
