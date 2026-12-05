/** Name shown in rooms: the profile override, else the Google name. */
export function playerName(user: { displayName: string | null; name: string | null }): string {
  return user.displayName ?? user.name ?? "Player";
}
