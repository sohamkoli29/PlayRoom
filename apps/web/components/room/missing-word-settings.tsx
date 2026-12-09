import {
  MISSING_WORD_LEVELS,
  MISSING_WORD_TIME_LIMITS,
  missingWordSettingsSchema,
  type MissingWordSettings,
} from "@playroom/shared";
import { Button } from "@/components/ui/button";

type Props = {
  settings: Record<string, unknown>;
  disabled: boolean;
  onChange: (next: MissingWordSettings) => void;
};

export function MissingWordSettingsPanel({ settings, disabled, onChange }: Props) {
  const parsed = missingWordSettingsSchema.safeParse(settings);
  const current = parsed.success ? parsed.data : missingWordSettingsSchema.parse({});
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium">Difficulty</p>
        {(["easy", "medium", "hard"] as const).map((level) => (
          <Button
            key={level}
            variant={level === current.difficulty ? "default" : "outline"}
            disabled={disabled}
            aria-pressed={level === current.difficulty}
            onClick={() => onChange({ ...current, difficulty: level })}
            className="justify-between capitalize"
          >
            <span>{level}</span>
            <span>
              {MISSING_WORD_LEVELS[level].size}×{MISSING_WORD_LEVELS[level].size}
            </span>
          </Button>
        ))}
      </div>
      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium">Game timer</p>
        <div className="grid grid-cols-4 gap-2">
          {[...MISSING_WORD_TIME_LIMITS, null].map((minutes) => (
            <Button
              key={minutes ?? "none"}
              size="sm"
              variant={minutes === current.timeLimit ? "default" : "outline"}
              disabled={disabled}
              aria-pressed={minutes === current.timeLimit}
              onClick={() => onChange({ ...current, timeLimit: minutes })}
            >
              {minutes === null ? "No limit" : `${minutes} min`}
            </Button>
          ))}
        </div>
      </div>
    </div>
  );
}