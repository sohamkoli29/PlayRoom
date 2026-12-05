"use client";

import { Copy, Link2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

// Older or embedded browsers can block the Clipboard API; fall back to execCommand.
function legacyCopy(text: string): boolean {
  const field = document.createElement("textarea");
  field.value = text;
  field.setAttribute("readonly", "");
  field.style.position = "fixed";
  field.style.opacity = "0";
  document.body.appendChild(field);
  field.select();
  const copied = document.execCommand("copy");
  field.remove();
  return copied;
}

async function copy(text: string, message: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(message);
  } catch {
    if (legacyCopy(text)) toast.success(message);
    else toast.error(`Couldn't copy. Copy it yourself: ${text}`);
  }
}

export function ShareButtons({ code }: { code: string }) {
  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" onClick={() => copy(code, "Room code copied")}>
        <Copy /> Copy code
      </Button>
      <Button
        variant="outline"
        onClick={() => copy(`${window.location.origin}/room/${code}?join`, "Invite link copied")}
      >
        <Link2 /> Copy invite link
      </Button>
    </div>
  );
}
