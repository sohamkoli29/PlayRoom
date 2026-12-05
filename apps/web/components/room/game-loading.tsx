import { LoaderCircle } from "lucide-react";

export function GameLoading() {
  return (
    <p className="flex items-center justify-center gap-2 p-8 text-sm text-muted-foreground">
      <LoaderCircle className="size-4 animate-spin" /> Loading the game…
    </p>
  );
}
