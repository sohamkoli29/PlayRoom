"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { toast } from "sonner";
import type { AckResponse } from "@playroom/shared";
import { Button } from "@/components/ui/button";

/** Leaves the room (room:leave, with the REST route as fallback), then goes to /games. */
export function LeaveRoomButton({ onLeave }: { onLeave: () => Promise<AckResponse> }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function onClick() {
    setPending(true);
    const result = await onLeave();
    if (!result.ok) {
      toast.error(result.error);
      setPending(false);
      return;
    }
    router.push("/games");
  }

  return (
    <Button variant="outline" onClick={onClick} disabled={pending}>
      <LogOut /> {pending ? "Leaving…" : "Leave"}
    </Button>
  );
}
