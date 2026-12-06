/**
 * Kept for compatibility: Milestone 7 threw this for settings that arrived in
 * Milestone 10. Every setting is supported now, so nothing throws it.
 */
export class NotYetSupportedError extends Error {
  constructor(what: string) {
    super(`${what} is not supported`);
    this.name = "NotYetSupportedError";
  }
}
