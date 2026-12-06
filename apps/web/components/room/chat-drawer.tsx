"use client";

import { useState } from "react";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { MessageSquare, XIcon } from "lucide-react";
import type { AckResponse, ReactionEmoji } from "@playroom/shared";
import { Button } from "@/components/ui/button";
import { useRoomStore } from "@/store/room-store";
import { ChatPanel } from "./chat-panel";
import { ReactionBar } from "./reactions";

type Props = {
  youId: string;
  disabled?: boolean;
  onSend: (text: string) => Promise<AckResponse>;
  onReact: (emoji: ReactionEmoji) => Promise<AckResponse>;
};

/**
 * In-game chat: a button with an unread count that opens a panel on the right.
 * It's non-modal and ignores outside clicks, so the board stays playable while
 * it's open.
 */
export function ChatDrawer({ youId, disabled, onSend, onReact }: Props) {
  const [open, setOpen] = useState(false);
  const count = useRoomStore((s) => s.messages.length);
  // Messages already seen: everything up to the last open or close.
  const [seen, setSeen] = useState(count);
  const unread = open ? 0 : Math.max(0, count - seen);
  const onOpenChange = (next: boolean) => {
    setOpen(next);
    setSeen(count);
  };

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange} modal={false} disablePointerDismissal>
      <DialogPrimitive.Trigger render={<Button variant="outline" size="sm" />}>
        <MessageSquare /> Chat
        {unread > 0 && (
          <span className="ml-1 rounded-full bg-primary px-1.5 text-xs text-primary-foreground tabular-nums">
            {unread}
          </span>
        )}
      </DialogPrimitive.Trigger>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Popup
          className="fixed inset-y-0 right-0 z-50 flex w-full max-w-sm flex-col gap-3 border-l bg-popover p-4 text-popover-foreground shadow-xl outline-none data-closed:animate-out data-closed:slide-out-to-right data-open:animate-in data-open:slide-in-from-right"
        >
          <div className="flex items-center justify-between">
            <DialogPrimitive.Title className="font-heading text-base font-medium">Chat</DialogPrimitive.Title>
            <DialogPrimitive.Close render={<Button variant="ghost" size="icon-sm" />}>
              <XIcon />
              <span className="sr-only">Close</span>
            </DialogPrimitive.Close>
          </div>
          <div className="min-h-0 flex-1">
            <ChatPanel youId={youId} disabled={disabled} onSend={onSend} />
          </div>
          <ReactionBar disabled={disabled} onReact={onReact} />
        </DialogPrimitive.Popup>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
