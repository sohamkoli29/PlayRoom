import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { signInWithGoogle } from "@/lib/auth-actions";
import { safeCallbackPath } from "@/lib/redirects";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { GoogleIcon } from "@/components/google-icon";

export const metadata: Metadata = { title: "Sign in · PlayRoom" };

// Auth.js error codes passed back as ?error=
const ERROR_MESSAGES: Record<string, string> = {
  AccessDenied: "Access was denied. While the Google app is in testing, only listed test users can sign in.",
  Configuration: "Sign-in isn't configured correctly on the server. Check the AUTH_* values in .env.local.",
  OAuthAccountNotLinked: "This email is already linked to a different sign-in method.",
};

type Props = {
  searchParams: Promise<{ callbackUrl?: string; error?: string }>;
};

export default async function LoginPage({ searchParams }: Props) {
  const { callbackUrl, error } = await searchParams;
  const destination = safeCallbackPath(callbackUrl);

  const session = await getSession();
  if (session?.user) redirect(destination);

  const errorMessage = error
    ? (ERROR_MESSAGES[error] ?? "Sign-in failed. Please try again.")
    : null;

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-6">
      <Card>
        <CardHeader className="text-center">
          <Link href="/" className="mb-2 text-3xl font-bold tracking-tight">
            PlayRoom
          </Link>
          <CardTitle className="text-xl">Sign in to play with friends</CardTitle>
          <CardDescription>
            Use your Google account. Your name and photo come from Google.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {errorMessage && (
            <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
              {errorMessage}
            </p>
          )}
          <form action={signInWithGoogle}>
            <input type="hidden" name="callbackUrl" value={destination} />
            <Button type="submit" size="lg" variant="outline" className="w-full">
              <GoogleIcon />
              Continue with Google
            </Button>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}
