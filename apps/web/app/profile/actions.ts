"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@playroom/db";
import { updateProfileSchema } from "@playroom/shared";
import { auth, updateSession } from "@/lib/auth";

export type ProfileFormState = { ok: boolean; message: string } | null;

export async function updateProfile(
  _prev: ProfileFormState,
  formData: FormData,
): Promise<ProfileFormState> {
  const session = await auth();
  if (!session?.user?.id) return { ok: false, message: "Your session expired. Sign in again." };

  const parsed = updateProfileSchema.safeParse({ displayName: formData.get("displayName") ?? "" });
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Invalid display name" };
  }

  await prisma.user.update({
    where: { id: session.user.id },
    data: { displayName: parsed.data.displayName },
  });

  // Re-issue the session cookie; the jwt callback re-reads the name from the DB.
  await updateSession({});
  revalidatePath("/", "layout");
  return {
    ok: true,
    message: parsed.data.displayName ? "Display name saved" : "Using your Google name again",
  };
}
