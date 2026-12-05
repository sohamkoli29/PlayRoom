import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function RoomNotFound() {
  return (
    <main className="mx-auto flex max-w-md flex-col items-center gap-4 px-6 py-24 text-center">
      <h1 className="text-2xl font-bold tracking-tight">Room not found</h1>
      <p className="text-muted-foreground">
        Check the code with your host. Codes are 6 letters and numbers, without 0, O, 1 or I.
      </p>
      <Button render={<Link href="/games" />} nativeButton={false}>
        Back to games
      </Button>
    </main>
  );
}
