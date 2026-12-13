// Adds DOM matchers such as toBeInTheDocument() and toHaveAttribute() to Vitest.
import "@testing-library/jest-dom/vitest";

// Tells React this is a test environment, so state updates wrapped in act() are
// supported. Testing Library sets it itself, but tests that import act() from
// "react" directly (like the Shadow DOM mount tests) need it set globally.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
