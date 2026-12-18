import { describe, expect, it } from "vitest";
import { upperDriveLetter } from "./windows-path.mjs";

describe("upperDriveLetter", () => {
  it("uppercases a lowercase drive letter on Windows", () => {
    expect(upperDriveLetter("c:\\Users\\me\\proj", "win32")).toBe("C:\\Users\\me\\proj");
    expect(upperDriveLetter("d:/work", "win32")).toBe("D:/work");
  });

  it("leaves an already uppercase drive letter alone", () => {
    expect(upperDriveLetter("C:\\Users\\me", "win32")).toBe("C:\\Users\\me");
  });

  it("only touches the start of the path", () => {
    expect(upperDriveLetter("C:\\data\\c:\\x", "win32")).toBe("C:\\data\\c:\\x");
    expect(upperDriveLetter("\\\\server\\share", "win32")).toBe("\\\\server\\share");
  });

  it("is a no-op on macOS and Linux, even for paths that look like drives", () => {
    for (const platform of ["darwin", "linux"]) {
      expect(upperDriveLetter("/Users/me/proj", platform)).toBe("/Users/me/proj");
      expect(upperDriveLetter("/c/Users/me", platform)).toBe("/c/Users/me");
      expect(upperDriveLetter("c:/odd/but/valid/posix/name", platform)).toBe(
        "c:/odd/but/valid/posix/name",
      );
    }
  });
});
