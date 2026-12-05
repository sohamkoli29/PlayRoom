"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ROOM_CODE_LENGTH, joinRoomSchema } from "@playroom/shared";
import { Button } from "@/components/ui/button";
import { postJson } from "@/lib/post-json";
import { RoomCodeInput } from "./room-code-input";

type Props = { id?: string; onJoined?: () => void };

export function JoinRoomForm({ id = "room-code", onJoined }: Props) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function join(value: string) {
    const parsed = joinRoomSchema.safeParse({ code: value });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Invalid room code");
      return;
    }
    setPending(true);
    setError(null);
    const result = await postJson<{ code: string }>("/api/rooms/join", parsed.data);
    if (!result.ok) {
      setError(result.error);
      setPending(false);
      return;
    }
    onJoined?.();
    router.push(`/room/${result.data.code}`);
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    void join(code);
  }

  const errorId = `${id}-error`;
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3" aria-describedby={errorId}>
      <RoomCodeInput
        id={id}
        value={code}
        onChange={(value) => {
          setCode(value);
          setError(null);
        }}
        invalid={error !== null}
        disabled={pending}
      />
      <p id={errorId} role="alert" className="min-h-5 text-sm text-destructive">
        {error}
      </p>
      <Button type="submit" disabled={pending || code.length !== ROOM_CODE_LENGTH}>
        {pending ? "Joining…" : "Join room"}
      </Button>
    </form>
  );
}
