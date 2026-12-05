"use client";

import { useState } from "react";
import { LogIn } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { JoinRoomForm } from "./join-room-form";

/** Header quick action: join any room by code. */
export function JoinRoomDialog() {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" />}>
        <LogIn /> Join a room
      </DialogTrigger>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Join a room</DialogTitle>
          <DialogDescription>Enter or paste the 6-character code your host shared.</DialogDescription>
        </DialogHeader>
        <JoinRoomForm id="header-room-code" onJoined={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}
