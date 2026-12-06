/** One held group: who holds it, which piece they grabbed and when they last moved it. */
export type Lock = { groupId: number; pieceId: number; userId: string; lastActivity: number };

/**
 * Group locks for the jigsaw (doc: "piece:grab locks a piece to one player").
 * Keyed by group id. A player holds at most one group at a time.
 */
export class LockTable {
  private readonly byGroup = new Map<number, Lock>();

  constructor(private readonly idleMs: number) {}

  get(groupId: number): Lock | undefined {
    return this.byGroup.get(groupId);
  }

  heldBy(userId: string): Lock | undefined {
    for (const lock of this.byGroup.values()) if (lock.userId === userId) return lock;
    return undefined;
  }

  /** Takes `groupId` for `userId`. Returns false if someone else holds it. */
  acquire(groupId: number, pieceId: number, userId: string, now: number): boolean {
    const current = this.byGroup.get(groupId);
    if (current && current.userId !== userId) return false;
    this.byGroup.set(groupId, { groupId, pieceId, userId, lastActivity: now });
    return true;
  }

  touch(groupId: number, now: number) {
    const lock = this.byGroup.get(groupId);
    if (lock) lock.lastActivity = now;
  }

  release(groupId: number): Lock | undefined {
    const lock = this.byGroup.get(groupId);
    this.byGroup.delete(groupId);
    return lock;
  }

  releaseAllOf(userId: string): Lock[] {
    const released = [...this.byGroup.values()].filter((lock) => lock.userId === userId);
    for (const lock of released) this.byGroup.delete(lock.groupId);
    return released;
  }

  /** Locks with no moves for `idleMs`, removed and returned. */
  releaseIdle(now: number): Lock[] {
    const idle = [...this.byGroup.values()].filter((lock) => now - lock.lastActivity >= this.idleMs);
    for (const lock of idle) this.byGroup.delete(lock.groupId);
    return idle;
  }

  all(): Lock[] {
    return [...this.byGroup.values()];
  }

  clear() {
    this.byGroup.clear();
  }
}
