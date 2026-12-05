"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { CreateRoomInput } from "@playroom/shared";
import { Button } from "@/components/ui/button";
import { postJson } from "@/lib/post-json";

export function CreateRoomButton({ gameSlug }: { gameSlug: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function onClick() {
    setPending(true);
    // Server fills in the default settings; the host edits them in the lobby later.
    const body: CreateRoomInput = { gameSlug, settings: {} };
    const result = await postJson<{ code: string }>("/api/rooms", body);
    if (!result.ok) {
      toast.error(result.error);
      setPending(false);
      return;
    }
    router.push(`/room/${result.data.code}`);
  }

  return (
    <Button size="lg" className="w-full" onClick={onClick} disabled={pending}>
      {pending ? "Creating room…" : "Create room"}
    </Button>
  );
}
