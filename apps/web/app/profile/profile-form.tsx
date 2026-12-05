"use client";

import { useActionState, useEffect } from "react";
import { toast } from "sonner";
import { DISPLAY_NAME_MAX } from "@playroom/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { updateProfile, type ProfileFormState } from "./actions";

type Props = { displayName: string | null; googleName: string | null };

export function ProfileForm({ displayName, googleName }: Props) {
  const [state, formAction, pending] = useActionState<ProfileFormState, FormData>(
    updateProfile,
    null,
  );

  useEffect(() => {
    if (!state) return;
    if (state.ok) toast.success(state.message);
    else toast.error(state.message);
  }, [state]);

  return (
    <form action={formAction} className="flex flex-col gap-2">
      <Label htmlFor="displayName">Display name</Label>
      <div className="flex gap-2">
        <Input
          id="displayName"
          name="displayName"
          defaultValue={displayName ?? ""}
          placeholder={googleName ?? "Your name"}
          maxLength={DISPLAY_NAME_MAX}
          aria-describedby="displayName-hint"
        />
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </Button>
      </div>
      <p id="displayName-hint" className="text-sm text-muted-foreground">
        Shown to other players. Leave it empty to use your Google name.
      </p>
    </form>
  );
}
