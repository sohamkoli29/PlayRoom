"use client";

import { ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH, normalizeRoomCode } from "@playroom/shared";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";

// Lower case is allowed here and uppercased in onChange.
const CODE_PATTERN = `^[${ROOM_CODE_ALPHABET}${ROOM_CODE_ALPHABET.toLowerCase()}]*$`;
const slots = Array.from({ length: ROOM_CODE_LENGTH }, (_, index) => index);

type Props = {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  onComplete?: (value: string) => void;
  invalid?: boolean;
  disabled?: boolean;
};

/** Six boxes; typing is uppercased and pasting "k7q-x4m" or a share link fills them. */
export function RoomCodeInput({ id, value, onChange, onComplete, invalid, disabled }: Props) {
  return (
    <InputOTP
      id={id}
      maxLength={ROOM_CODE_LENGTH}
      value={value}
      onChange={(next) => onChange(next.toUpperCase())}
      onComplete={onComplete}
      pattern={CODE_PATTERN}
      pasteTransformer={(pasted) => {
        // Accept a pasted invite link as well as a bare code.
        const fromLink = /\/room\/([^/?#\s]+)/i.exec(pasted)?.[1];
        return normalizeRoomCode(fromLink ?? pasted).slice(0, ROOM_CODE_LENGTH);
      }}
      inputMode="text"
      autoCapitalize="characters"
      autoComplete="off"
      disabled={disabled}
      aria-invalid={invalid || undefined}
      aria-label="Room code"
    >
      <InputOTPGroup>
        {slots.map((index) => (
          <InputOTPSlot
            key={index}
            index={index}
            aria-invalid={invalid || undefined}
            className="size-11 font-mono text-lg uppercase"
          />
        ))}
      </InputOTPGroup>
    </InputOTP>
  );
}
