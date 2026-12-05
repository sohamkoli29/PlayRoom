import Link from "next/link";
import { getSession } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { UserMenu } from "@/components/user-menu";
import { JoinRoomDialog } from "@/components/room/join-room-dialog";

export async function SiteHeader() {
  const session = await getSession();
  const user = session?.user;
  // The header is only for signed-in pages.
  if (!user) return null;

  return (
    <header className="border-b">
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-6">
        <Link href="/" className="text-lg font-bold tracking-tight">
          PlayRoom
        </Link>
        <nav className="flex items-center gap-2">
          <Button variant="ghost" render={<Link href="/games" />} nativeButton={false}>
            Games
          </Button>
          <JoinRoomDialog />
          <UserMenu name={user.name ?? "Player"} email={user.email} image={user.image} />
        </nav>
      </div>
    </header>
  );
}
