/**
 * Splits CLIENT_ORIGIN into exact origins for CORS: "https://a.app, http://localhost:3000/"
 * becomes ["https://a.app", "http://localhost:3000"]. Throws on anything that isn't a bare
 * http(s) origin, so a typo fails the deploy instead of silently blocking every browser.
 */
export function parseClientOrigins(value: string): string[] {
  const origins = value
    .split(",")
    .map((entry) => entry.trim().replace(/\/+$/, ""))
    .filter(Boolean);
  if (origins.length === 0) throw new Error("CLIENT_ORIGIN has no origins");
  for (const origin of origins) {
    let url: URL;
    try {
      url = new URL(origin);
    } catch {
      throw new Error(`CLIENT_ORIGIN entry "${origin}" is not a URL`);
    }
    if ((url.protocol !== "https:" && url.protocol !== "http:") || url.origin !== origin) {
      throw new Error(`CLIENT_ORIGIN entry "${origin}" must be just https://host (no path)`);
    }
  }
  return [...new Set(origins)];
}
