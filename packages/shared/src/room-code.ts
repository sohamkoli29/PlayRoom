/** Room code alphabet: no 0/O/1/I, so codes are easy to read aloud. */
export const ROOM_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const ROOM_CODE_LENGTH = 6;

const ROOM_CODE_PATTERN = new RegExp(`^[${ROOM_CODE_ALPHABET}]{${ROOM_CODE_LENGTH}}$`);

/** " k7q-x4m " → "K7QX4M": trims, uppercases, strips spaces and dashes. */
export function normalizeRoomCode(value: string): string {
  return value.replace(/[\s-]/g, "").toUpperCase();
}

export function isValidRoomCode(code: string): boolean {
  return ROOM_CODE_PATTERN.test(code);
}

/**
 * Random code from the alphabet. Pass a CSPRNG-backed `randomInt(max)`
 * returning 0..max-1, e.g. node:crypto's randomInt on the server.
 */
export function generateRoomCode(randomInt: (max: number) => number): string {
  let code = "";
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
    code += ROOM_CODE_ALPHABET[randomInt(ROOM_CODE_ALPHABET.length)];
  }
  return code;
}
