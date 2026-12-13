import { render, screen } from "@testing-library/react";

// Temporary smoke test: proves React + jsdom + Testing Library work together.
// Remove once real component tests exist.
describe("test infrastructure", () => {
  it("renders a React element into jsdom", () => {
    render(<p>hello warnly</p>);
    expect(screen.getByText("hello warnly")).toBeInTheDocument();
  });
});
