import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// jsdom has no FontFace: these tests install a fake one and re-import the module each time,
// because loadRubik() keeps its "already loaded" state at module level.
class FakeFontFace {
  static created: FakeFontFace[] = [];
  loaded = false;
  constructor(
    public family: string,
    public source: unknown,
    public descriptors: Record<string, string>,
  ) {
    FakeFontFace.created.push(this);
  }
  load() {
    this.loaded = true;
    return Promise.resolve(this);
  }
}

const added: FakeFontFace[] = [];

beforeEach(() => {
  vi.resetModules();
  FakeFontFace.created = [];
  added.length = 0;
  vi.stubGlobal("FontFace", FakeFontFace);
  Object.defineProperty(document, "fonts", {
    configurable: true,
    value: { add: (face: FakeFontFace) => added.push(face) },
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  Reflect.deleteProperty(document, "fonts");
});

describe("loadRubik", () => {
  it("registers a Latin and a Hebrew face of family Rubik from embedded bytes", async () => {
    const { loadRubik, RUBIK_FAMILY } = await import("./loadRubik");
    await loadRubik();

    expect(added).toHaveLength(2);
    for (const face of added) {
      expect(face.family).toBe(RUBIK_FAMILY);
      expect(face.source).toBeInstanceOf(ArrayBuffer); // bytes, not a URL: no network, no CSP
      expect((face.source as ArrayBuffer).byteLength).toBeGreaterThan(1000);
      expect(face.loaded).toBe(true);
      expect(face.descriptors.weight).toBe("400 700");
    }
    const ranges = added.map((face) => face.descriptors.unicodeRange);
    expect(ranges.some((r) => r.includes("U+0590-05FF"))).toBe(true); // Hebrew
    expect(ranges.some((r) => r.includes("U+0000-00FF"))).toBe(true); // Latin
  });

  it("embeds real WOFF2 data (file signature)", async () => {
    const { loadRubik } = await import("./loadRubik");
    await loadRubik();
    for (const face of added) {
      const signature = String.fromCharCode(...new Uint8Array(face.source as ArrayBuffer, 0, 4));
      expect(signature).toBe("wOF2");
    }
  });

  it("is idempotent: many mounts register the font only once", async () => {
    const { loadRubik } = await import("./loadRubik");
    await Promise.all([loadRubik(), loadRubik(), loadRubik()]);
    expect(added).toHaveLength(2);
  });

  it("does nothing (and does not throw) where FontFace does not exist", async () => {
    vi.unstubAllGlobals();
    vi.stubGlobal("FontFace", undefined);
    const { loadRubik } = await import("./loadRubik");
    await expect(loadRubik()).resolves.toBeUndefined();
    expect(added).toHaveLength(0);
  });
});

describe("loadRubik failure protection", () => {
  it("a FontFace constructor that throws never throws out of loadRubik", async () => {
    vi.stubGlobal(
      "FontFace",
      class {
        constructor() {
          throw new SyntaxError("invalid descriptor");
        }
      },
    );
    const { loadRubik } = await import("./loadRubik");
    expect(() => loadRubik()).not.toThrow();
    await expect(loadRubik()).resolves.toBeUndefined();
    expect(added).toHaveLength(0);
  });

  it("document.fonts.add throwing is contained too", async () => {
    Object.defineProperty(document, "fonts", {
      configurable: true,
      value: {
        add: () => {
          throw new Error("blocked");
        },
      },
    });
    const { loadRubik } = await import("./loadRubik");
    await expect(loadRubik()).resolves.toBeUndefined();
  });

  it("mountInShadow still mounts when the font cannot be created", async () => {
    vi.stubGlobal(
      "FontFace",
      class {
        constructor() {
          throw new Error("boom");
        }
      },
    );
    const { mountInShadow } = await import("../shadow/mountInShadow");
    const parent = document.createElement("div");
    document.body.append(parent);
    let mount: ReturnType<typeof mountInShadow> | undefined;
    await act(async () => {
      mount = mountInShadow(parent, null, { language: "en" });
    });
    expect(parent.querySelectorAll("warnly-ui")).toHaveLength(1);
    await act(async () => mount!.unmount());
    parent.remove();
  });
});

describe("dataUrlToBytes", () => {
  it("decodes a base64 data URL without fetch", async () => {
    const { dataUrlToBytes } = await import("./loadRubik");
    expect(Array.from(dataUrlToBytes("data:font/woff2;base64,AQID"))).toEqual([1, 2, 3]);
  });

  it("rejects anything that is not a data URL", async () => {
    const { dataUrlToBytes } = await import("./loadRubik");
    expect(() => dataUrlToBytes("/assets/rubik.woff2")).toThrow();
  });
});
