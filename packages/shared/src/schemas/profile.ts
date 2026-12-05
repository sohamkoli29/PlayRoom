import { z } from "zod";

export const DISPLAY_NAME_MIN = 2;
export const DISPLAY_NAME_MAX = 24;

// An empty field clears the override, so the Google name is shown again.
export const updateProfileSchema = z.object({
  displayName: z
    .string()
    .trim()
    .refine(
      (value) =>
        value === "" || (value.length >= DISPLAY_NAME_MIN && value.length <= DISPLAY_NAME_MAX),
      `Display name must be ${DISPLAY_NAME_MIN}–${DISPLAY_NAME_MAX} characters`,
    )
    .transform((value) => (value === "" ? null : value)),
});

export type UpdateProfileInput = z.input<typeof updateProfileSchema>;
