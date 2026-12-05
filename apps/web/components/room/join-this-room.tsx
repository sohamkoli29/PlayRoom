"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { postJson } from "@/lib/post-json";

/** Join button for someone who opened /room/CODE without the invite link's ?join. */
export function JoinThisRoom({ code }: { code: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function onClick() {
    setPending(true);
    const result = await postJson<{ code: string }>("/api/rooms/join", { code });
    if (!result.ok) {
      toast.error(result.error);
      setPending(false);
      return;
    }
    router.refresh();
  }

  return (
    <Button size="lg" onClick={onClick} disabled={pending}>
      {pending ? "Joining…" : "Join room"}
    </Button>
  );
}
