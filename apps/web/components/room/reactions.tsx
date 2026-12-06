"use client";

import { useEffect } from "react";
import { toast } from "sonner";
import { REACTION_EMOJIS, type AckResponse, type ReactionEmoji } from "@playroom/shared";
import { Button } from "@/components/ui/button";
import { useRoomStore, type FloatingReaction } from "@/store/room-store";

const FLOAT_MS = 2_600;

export function ReactionBar({
  disabled,
  onReact,
  compact = false,
}: {
  disabled?: boolean;
  onReact: (emoji: ReactionEmoji) => Promise<AckResponse>;
  /** Smaller buttons for the dock's chat panel. */
  compact?: boolean;
}) {
  async function react(emoji: ReactionEmoji) {
    const result = await onReact(emoji);
    if (!result.ok) toast.error(result.error);
  }
  return (
    <div className="flex flex-wrap gap-1" role="group" aria-label="Send a reaction">
      {REACTION_EMOJIS.map((emoji) => (
        <Button
          key={emoji}
          variant="ghost"
          size={compact ? "icon-sm" : "icon"}
          className={compact ? "text-lg" : "text-xl"}
          disabled={disabled}
          onClick={() => void react(emoji)}
          aria-label={`React with ${emoji}`}
        >
          {emoji}
        </Button>
      ))}
    </div>
  );
}

/** Everyone's reactions, floating up over the lobby. */
export function FloatingReactions() {
  const reactions = useRoomStore((s) => s.reactions);
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 h-0" aria-hidden>
      {reactions.map((reaction) => (
        <Floater key={reaction.id} reaction={reaction} />
      ))}
    </div>
  );
}

function Floater({ reaction }: { reaction: FloatingReaction }) {
  const removeReaction = useRoomStore((s) => s.removeReaction);
  useEffect(() => {
    const timer = setTimeout(() => removeReaction(reaction.id), FLOAT_MS);
    return () => clearTimeout(timer);
  }, [reaction.id, removeReaction]);

  return (
    <span
      className="absolute bottom-6 text-4xl"
      style={{ left: `${reaction.x}%`, animation: `float-up ${FLOAT_MS}ms ease-out forwards` }}
    >
      {reaction.emoji}
    </span>
  );
}
