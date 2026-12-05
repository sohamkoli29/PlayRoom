"use client";

import { useState } from "react";
import { Play } from "lucide-react";
import { toast } from "sonner";
import type { AckResponse } from "@playroom/shared";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

type Props = {
  /** Why the game can't start yet, or null when it can. */
  blockedReason: string | null;
  onStart: () => Promise<AckResponse>;
};

/** Host only. When disabled, hovering or focusing explains why. */
export function StartButton({ blockedReason, onStart }: Props) {
  const [pending, setPending] = useState(false);

  async function start() {
    setPending(true);
    const result = await onStart();
    setPending(false);
    if (!result.ok) toast.error(result.error);
  }

  const button = (
    <Button
      size="lg"
      className="w-full"
      disabled={blockedReason !== null || pending}
      onClick={() => void start()}
    >
      <Play /> {pending ? "Starting…" : "Start game"}
    </Button>
  );

  if (blockedReason === null) return button;
  return (
    <div className="flex flex-col gap-2">
      <Tooltip>
        {/* A disabled button gets no pointer events, so the wrapper carries the tooltip. */}
        <TooltipTrigger render={<span tabIndex={0} className="block cursor-not-allowed" />}>
          {button}
        </TooltipTrigger>
        <TooltipContent>{blockedReason}</TooltipContent>
      </Tooltip>
      <p className="text-center text-sm text-muted-foreground">{blockedReason}</p>
    </div>
  );
}
