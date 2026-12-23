// Adds DOM matchers such as toBeInTheDocument() and toHaveAttribute() to Vitest.
import "@testing-library/jest-dom/vitest";

// Tells React this is a test environment, so state updates wrapped in act() are
// supported. Testing Library sets it itself, but tests that import act() from
// "react" directly (like the Shadow DOM mount tests) need it set globally.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// Many test files run in parallel, so on a busy machine an element can take longer than Testing
// Library's default 1 s to appear. A longer wait only makes a slow run pass; it never hides a failure.
import { configure } from "@testing-library/react";
configure({ asyncUtilTimeout: 4000 });
