"use client";

import { Crown, Flag, Frame, Handshake, Zap, type LucideIcon } from "lucide-react";
import { BADGES, badgeIdSchema, type BadgeId } from "@playroom/shared";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

const ICONS: Record<BadgeId, { icon: LucideIcon; className: string }> = {
  mvp: { icon: Crown, className: "bg-amber-500/15 text-amber-600 dark:text-amber-400" },
  "edge-master": { icon: Frame, className: "bg-sky-500/15 text-sky-600 dark:text-sky-400" },
  "speed-demon": { icon: Zap, className: "bg-orange-500/15 text-orange-600 dark:text-orange-400" },
  "team-player": { icon: Handshake, className: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400" },
  finisher: { icon: Flag, className: "bg-violet-500/15 text-violet-600 dark:text-violet-400" },
};

/**
 * A player's badges as small icons, each with a tooltip. Takes plain strings
 * (they come from the database too) and skips any it doesn't know.
 */
export function BadgeIcons({ badges, className }: { badges: readonly string[]; className?: string }) {
  const known = badges.flatMap((b) => {
    const parsed = badgeIdSchema.safeParse(b);
    return parsed.success ? [parsed.data] : [];
  });
  if (known.length === 0) return null;
  return (
    <span className={cn("flex items-center gap-1", className)}>
      {known.map((id) => {
        const { icon: Icon, className: tone } = ICONS[id];
        const { label, description } = BADGES[id];
        return (
          <Tooltip key={id}>
            <TooltipTrigger
              render={
                <span
                  tabIndex={0}
                  aria-label={`${label}: ${description}`}
                  className={cn("inline-flex size-6 items-center justify-center rounded-full", tone)}
                />
              }
            >
              <Icon className="size-3.5" aria-hidden />
            </TooltipTrigger>
            <TooltipContent>
              <span className="font-semibold">{label}</span> · {description}
            </TooltipContent>
          </Tooltip>
        );
      })}
    </span>
  );
}
