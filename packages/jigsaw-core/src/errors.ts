/** Thrown for settings the generator will support in a later milestone. */
export class NotYetSupportedError extends Error {
  constructor(what: string) {
    super(`${what} is coming in Milestone 10`);
    this.name = "NotYetSupportedError";
  }
}
