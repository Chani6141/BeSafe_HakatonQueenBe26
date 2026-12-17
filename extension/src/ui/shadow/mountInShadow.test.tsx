import { act } from "react";
import { mountInShadow, type ShadowMount } from "./mountInShadow";
import { dirFor } from "./direction";

// jsdom does not implement real CSS cascading across shadow boundaries, so style
// isolation itself is verified in a real browser (Playwright, see the Playground).
// These tests cover the mounting contract: structure, lifecycle and "do no harm".

let parent: HTMLElement;
let mount: ShadowMount | null;

function mountNow(node: React.ReactNode, language: "he" | "en" = "en", extraCss?: string[]) {
  act(() => {
    mount = mountInShadow(parent, node, { language, extraCss });
  });
  return mount!;
}

beforeEach(() => {
  parent = document.createElement("div");
  parent.innerHTML = '<p class="ig" data-x="1">Instagram text</p>';
  document.body.append(parent);
  mount = null;
});

afterEach(async () => {
  // unmount() releases the React root in a microtask, so flush it with async act.
  await act(async () => mount?.unmount());
  parent.remove();
});

describe("direction", () => {
  it("maps Hebrew to rtl and English to ltr", () => {
    expect(dirFor("he")).toBe("rtl");
    expect(dirFor("en")).toBe("ltr");
  });
});

describe("mountInShadow", () => {
  it("adds one host with an open shadow root and renders React inside it", () => {
    const m = mountNow(<span id="hello">hello</span>);
    expect(parent.querySelectorAll("warnly-ui")).toHaveLength(1);
    expect(m.host.shadowRoot).toBe(m.shadowRoot);
    expect(m.shadowRoot.querySelector("#hello")?.textContent).toBe("hello");
    // The content lives in the shadow tree, not in the host page's DOM.
    expect(parent.querySelector("#hello")).toBeNull();
  });

  it("injects the design tokens and base styles into the shadow root", () => {
    const m = mountNow(<span />);
    const css = m.shadowRoot.querySelector("style")?.textContent ?? "";
    expect(css).toContain("--w-primary");
    expect(css).toContain("all: initial");
  });

  it("appends extra CSS after the shared styles", () => {
    const m = mountNow(<span />, "en", [".extra{color:red}"]);
    const css = m.shadowRoot.querySelector("style")?.textContent ?? "";
    expect(css.indexOf(".extra")).toBeGreaterThan(css.indexOf("--w-primary"));
  });

  it("uses rtl and lang=he for Hebrew", () => {
    const m = mountNow(<span />, "he");
    const root = m.shadowRoot.querySelector(".warnly-root")!;
    expect(root).toHaveAttribute("dir", "rtl");
    expect(root).toHaveAttribute("lang", "he");
  });

  it("uses ltr and lang=en for English", () => {
    const m = mountNow(<span />, "en");
    const root = m.shadowRoot.querySelector(".warnly-root")!;
    expect(root).toHaveAttribute("dir", "ltr");
    expect(root).toHaveAttribute("lang", "en");
  });

  it("does not change any existing host page node", () => {
    const ig = parent.querySelector(".ig")!;
    const before = ig.outerHTML;
    const parentAttrs = parent.getAttributeNames().join(",");
    mountNow(<span>x</span>);
    expect(ig.outerHTML).toBe(before);
    expect(parent.getAttributeNames().join(",")).toBe(parentAttrs);
    expect(parent.children).toHaveLength(2); // Instagram's <p> + our host
  });

  it("inserts the host before a given node", () => {
    const ig = parent.querySelector(".ig")!;
    act(() => {
      mount = mountInShadow(parent, <span />, { language: "en", before: ig });
    });
    expect(parent.firstElementChild?.tagName.toLowerCase()).toBe("warnly-ui");
  });

  it("update() re-renders in place without creating a second host", () => {
    const m = mountNow(<span id="a">one</span>);
    act(() => m.update(<span id="a">two</span>));
    expect(m.shadowRoot.querySelector("#a")?.textContent).toBe("two");
    expect(parent.querySelectorAll("warnly-ui")).toHaveLength(1);
  });

  it("unmount() removes the host immediately and releases React's rendered content", async () => {
    const m = mountNow(<span id="gone">x</span>);
    m.unmount();
    // Gone from the page synchronously...
    expect(parent.querySelector("warnly-ui")).toBeNull();
    // ...and React's tree is torn down right after (microtask).
    await act(async () => {});
    expect(m.shadowRoot.querySelector("#gone")).toBeNull();
  });

  it("unmount() is safe to call from inside another React render/effect cleanup", async () => {
    // Regression: unmounting a root synchronously while another root is rendering
    // makes React log "Attempted to synchronously unmount a root while React was
    // already rendering". The Playground hit this from a useEffect cleanup.
    const errors: unknown[] = [];
    const spy = vi.spyOn(console, "error").mockImplementation((...a) => void errors.push(a));
    const { render } = await import("@testing-library/react");
    const { useEffect } = await import("react");
    function Outer() {
      useEffect(() => {
        let m!: ShadowMount;
        m = mountInShadow(parent, <span id="inner" />, { language: "en" });
        return () => m.unmount(); // cleanup runs during Outer's unmount commit
      }, []);
      return null;
    }
    const view = render(<Outer />);
    await act(async () => {});
    view.unmount();
    await act(async () => {});
    spy.mockRestore();
    expect(errors).toEqual([]);
    expect(parent.querySelector("warnly-ui")).toBeNull();
  });

  it("unmount() is safe to call twice, and update() after it is a no-op", async () => {
    const m = mountNow(<span />);
    m.unmount();
    expect(() => m.unmount()).not.toThrow();
    expect(() => m.update(<span id="late" />)).not.toThrow();
    await act(async () => {});
    expect(parent.querySelector("warnly-ui")).toBeNull();
  });

  it("supports several independent mounts at once", async () => {
    const a = mountNow(<span id="a" />);
    let b!: ShadowMount;
    act(() => {
      b = mountInShadow(parent, <span id="b" />, { language: "he" });
    });
    expect(parent.querySelectorAll("warnly-ui")).toHaveLength(2);
    await act(async () => a.unmount());
    expect(parent.querySelectorAll("warnly-ui")).toHaveLength(1);
    expect(b.shadowRoot.querySelector("#b")).not.toBeNull();
    await act(async () => b.unmount());
  });
});
