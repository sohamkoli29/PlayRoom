import type { ApiError } from "@playroom/shared";

export type PostResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; code?: ApiError["code"] };

/** Client helper: POST JSON and return the body, or the API's error message and code. */
export async function postJson<T>(url: string, body?: unknown): Promise<PostResult<T>> {
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body ?? {}),
    });
    const json = (await response.json().catch(() => null)) as T | ApiError | null;
    if (!response.ok) {
      const apiError = json && typeof json === "object" && "error" in json ? json : null;
      return { ok: false, error: apiError?.error ?? "Something went wrong", code: apiError?.code };
    }
    return { ok: true, data: json as T };
  } catch {
    return { ok: false, error: "Network error, check your connection" };
  }
}
