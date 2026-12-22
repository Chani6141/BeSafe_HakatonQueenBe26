/**
 * The router's basename from Vite's `BASE_URL`: "/" stays "/" (dev server, tests), and "/app/"
 * becomes "/app" (the production build, served by the backend under /app).
 */
export function routerBasename(baseUrl: string): string {
  const trimmed = baseUrl.replace(/\/+$/, "");
  return trimmed === "" ? "/" : trimmed;
}
