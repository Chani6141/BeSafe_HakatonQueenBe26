// Starts Vitest from a working directory whose drive letter is UPPERCASE on Windows.
//
// Why: some shells (for example a Git Bash session opened by an editor) start Node with a
// lowercase drive letter ("c:\Users\..."). Node's ESM loader treats file:///c:/... and
// file:///C:/... as two different modules, so "vitest" gets loaded twice in one run. The
// symptoms are "Invalid Chai property: toBeInTheDocument" (jest-dom extends the wrong
// `expect`) and "Vitest failed to find the runner". Starting Vitest from the uppercase path
// makes every import resolve to the same copy.
//
// Cross-platform: only Node built-ins are used, paths are built with node:path, the vitest
// binary is read from vitest's own package.json (no hard-coded file name), and on macOS and
// Linux upperDriveLetter() returns the path unchanged, so the script just forwards to Vitest.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { upperDriveLetter } from "./windows-path.mjs";

const cwd = upperDriveLetter(process.cwd());
const require = createRequire(join(cwd, "package.json"));

const vitestPackagePath = require.resolve("vitest/package.json");
const vitestPackage = JSON.parse(readFileSync(vitestPackagePath, "utf8"));
const bin = typeof vitestPackage.bin === "string" ? vitestPackage.bin : vitestPackage.bin.vitest;
const vitestBin = join(dirname(vitestPackagePath), bin);

const result = spawnSync(process.execPath, [vitestBin, ...process.argv.slice(2)], {
  cwd,
  stdio: "inherit",
});
// A null status means the child was killed by a signal: report that as a failure.
process.exit(result.status ?? 1);
