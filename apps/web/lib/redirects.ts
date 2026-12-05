export const DEFAULT_AFTER_LOGIN = "/games";

/**
 * Only allow same-site paths as a post-login destination, so a crafted
 * ?callbackUrl= can't send users to another site.
 */
export function safeCallbackPath(value: unknown): string {
  if (typeof value !== "string") return DEFAULT_AFTER_LOGIN;
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) {
    return DEFAULT_AFTER_LOGIN;
  }
  if (value === "/login" || value.startsWith("/login?")) return DEFAULT_AFTER_LOGIN;
  return value;
}

export function loginPath(callbackPath: string): string {
  return `/login?callbackUrl=${encodeURIComponent(callbackPath)}`;
}
