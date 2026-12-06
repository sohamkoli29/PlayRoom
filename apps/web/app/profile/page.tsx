import type { Metadata } from "next";
import { prisma } from "@playroom/db";
import { requireUser } from "@/lib/auth";
import { BadgeIcons } from "@/components/badge-icons";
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

const RECENT_GAMES = 10;
const dateFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });

export default async function ProfilePage() {
  const { id } = await requireUser("/profile");

  // Stats come from GameResult: one row per finished game (Milestone 9).
  const [user, gamesPlayed, puzzlesCompleted, recent] = await Promise.all([
    prisma.user.findUniqueOrThrow({
      where: { id },
      select: { name: true, displayName: true, email: true, image: true, totalPoints: true },
    }),
    prisma.gameResult.count({ where: { userId: id } }),
    prisma.gameResult.count({ where: { userId: id, completed: true } }),
    prisma.gameResult.findMany({
      where: { userId: id },
      orderBy: { endedAt: "desc" },
      take: RECENT_GAMES,
      select: {
        id: true,
        score: true,
        badges: true,
        endedAt: true,
        room: { select: { game: { select: { name: true } } } },
      },
    }),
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

      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Total points" value={user.totalPoints} />
        <Stat label="Games played" value={gamesPlayed} />
        <Stat label="Puzzles completed" value={puzzlesCompleted} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Recent games</CardTitle>
          <CardDescription>Your last {RECENT_GAMES} games.</CardDescription>
        </CardHeader>
        <CardContent>
          {recent.length === 0 ? (
            <p className="text-sm text-muted-foreground">No finished games yet.</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-muted-foreground">
                <tr>
                  <th className="pb-2 font-medium">Game</th>
                  <th className="pb-2 font-medium">Date</th>
                  <th className="pb-2 font-medium">Badges</th>
                  <th className="pb-2 text-right font-medium">Score</th>
                </tr>
              </thead>
              <tbody>
                {recent.map((game) => (
                  <tr key={game.id} className="border-t">
                    <td className="py-2 font-medium">{game.room.game.name}</td>
                    <td className="py-2 text-muted-foreground tabular-nums">
                      <time dateTime={game.endedAt.toISOString()}>{dateFormat.format(game.endedAt)}</time>
                    </td>
                    <td className="py-2">
                      <BadgeIcons badges={game.badges} />
                    </td>
                    <td className="py-2 text-right font-mono font-semibold tabular-nums">{game.score}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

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
