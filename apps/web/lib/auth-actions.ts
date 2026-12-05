"use server";

import { signIn, signOut } from "@/lib/auth";
import { safeCallbackPath } from "@/lib/redirects";

export async function signInWithGoogle(formData: FormData) {
  await signIn("google", { redirectTo: safeCallbackPath(formData.get("callbackUrl")) });
}

export async function signOutAction() {
  await signOut({ redirectTo: "/" });
}
