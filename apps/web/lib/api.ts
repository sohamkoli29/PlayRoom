import type { z } from "zod";
import { auth } from "@/lib/auth";
import type { ApiError } from "@playroom/shared";

export function jsonError(status: number, error: string, code?: ApiError["code"]) {
  return Response.json({ error, ...(code ? { code } : {}) } satisfies ApiError, { status });
}

/** Signed-in user id for a route handler, or null (proxy.ts already 401s most cases). */
export async function apiUserId(): Promise<string | null> {
  const session = await auth();
  return session?.user?.id ?? null;
}

/** Parses a JSON body with a shared Zod schema. */
export async function parseBody<T extends z.ZodType>(
  request: Request,
  schema: T,
): Promise<{ ok: true; data: z.output<T> } | { ok: false; response: Response }> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return { ok: false, response: jsonError(400, "Request body must be JSON") };
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return {
      ok: false,
      response: jsonError(400, parsed.error.issues[0]?.message ?? "Invalid request"),
    };
  }
  return { ok: true, data: parsed.data };
}
