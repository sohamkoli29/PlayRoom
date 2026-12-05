"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { SendHorizontal } from "lucide-react";
import { toast } from "sonner";
import { CHAT_MAX_LENGTH, type AckResponse } from "@playroom/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { useRoomStore } from "@/store/room-store";

const timeFormat = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });

type Props = {
  youId: string;
  disabled?: boolean;
  onSend: (text: string) => Promise<AckResponse>;
};

/** Room chat. Messages are plain React text, never rendered as HTML. */
export function ChatPanel({ youId, disabled, onSend }: Props) {
  const messages = useRoomStore((s) => s.messages);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);

  // Follow new messages unless the reader has scrolled up to read older ones.
  useEffect(() => {
    const list = listRef.current;
    if (list && stickToBottom.current) list.scrollTop = list.scrollHeight;
  }, [messages]);

  function onScroll() {
    const list = listRef.current;
    if (!list) return;
    stickToBottom.current = list.scrollHeight - list.scrollTop - list.clientHeight < 40;
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    setSending(true);
    const result = await onSend(trimmed);
    setSending(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    setText("");
    stickToBottom.current = true;
  }

  const remaining = CHAT_MAX_LENGTH - text.length;
  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <div
        ref={listRef}
        onScroll={onScroll}
        className="min-h-0 flex-1 overflow-y-auto pr-1"
        role="log"
        aria-live="polite"
        aria-label="Chat messages"
      >
        {messages.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            No messages yet. Say hi!
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {messages.map((message) => (
              <li key={message.id} className="text-sm break-words">
                <span
                  className={cn("font-semibold", message.userId === youId && "text-primary")}
                >
                  {message.userId === youId ? "You" : message.name}
                </span>
                <span className="ml-2 text-xs text-muted-foreground">
                  {timeFormat.format(message.at)}
                </span>
                <p className="whitespace-pre-wrap">{message.text}</p>
              </li>
            ))}
          </ul>
        )}
      </div>

      <form onSubmit={onSubmit} className="flex flex-col gap-1">
        <div className="flex gap-2">
          <Input
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={CHAT_MAX_LENGTH}
            placeholder={disabled ? "Connecting…" : "Message the room"}
            disabled={disabled}
            aria-label="Chat message"
            autoComplete="off"
          />
          <Button
            type="submit"
            size="icon"
            disabled={disabled || sending || text.trim().length === 0}
            aria-label="Send message"
          >
            <SendHorizontal />
          </Button>
        </div>
        {remaining <= 50 && (
          <p className="text-right text-xs text-muted-foreground">{remaining} characters left</p>
        )}
      </form>
    </div>
  );
}
