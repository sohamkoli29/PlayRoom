"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { postJson } from "@/lib/post-json";

export function LeaveRoomButton({ code }: { code: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function onClick() {
    setPending(true);
    const result = await postJson<{ ok: true }>(`/api/rooms/${code}/leave`);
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
