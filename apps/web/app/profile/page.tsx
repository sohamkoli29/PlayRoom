import type { Metadata } from "next";
import { prisma } from "@playroom/db";
import { requireUser } from "@/lib/auth";
import { UserAvatar } from "@/components/user-avatar";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ProfileForm } from "./profile-form";

export const metadata: Metadata = { title: "Profile · PlayRoom" };

export default async function ProfilePage() {
  const { id } = await requireUser("/profile");

  const [user, gamesPlayed] = await Promise.all([
    prisma.user.findUniqueOrThrow({
      where: { id },
      select: { name: true, displayName: true, email: true, image: true, totalPoints: true },
    }),
    prisma.roomPlayer.count({ where: { userId: id } }),
  ]);
  const shownName = user.displayName ?? user.name ?? "Player";

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-6 px-6 py-12">
      <div className="flex items-center gap-4">
        <UserAvatar name={shownName} image={user.image} className="size-16" />
        <div className="min-w-0">
          <h1 className="truncate text-3xl font-bold tracking-tight">{shownName}</h1>
          <p className="truncate text-muted-foreground">{user.email}</p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Stat label="Total points (credits)" value={user.totalPoints} />
        <Stat label="Games played" value={gamesPlayed} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Profile</CardTitle>
          <CardDescription>
            Google name: {user.name ?? "not set"}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ProfileForm displayName={user.displayName} googleName={user.name} />
        </CardContent>
      </Card>
    </main>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <Card>
      <CardHeader>
        <CardDescription>{label}</CardDescription>
        <CardTitle className="text-3xl tabular-nums">{value.toLocaleString()}</CardTitle>
      </CardHeader>
    </Card>
  );
}
