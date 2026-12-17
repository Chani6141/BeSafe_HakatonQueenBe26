/**
 * Makes the drive letter of a Windows path uppercase ("c:\x" -> "C:\x").
 * Any other platform, and any path without a drive letter, is returned unchanged, so this is
 * a no-op on macOS and Linux (a POSIX path such as "/c/x" or "c:/x" must never be touched).
 */
export function upperDriveLetter(path, platform = process.platform) {
  if (platform !== "win32") return path;
  return path.replace(/^[a-z]:/, (drive) => drive.toUpperCase());
}
