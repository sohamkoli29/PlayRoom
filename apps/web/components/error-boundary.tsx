"use client";

import { Component, type ErrorInfo, type ReactNode } from "react";
import { RotateCcw, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Props = {
  /** Which part of the room this guards, for the message ("the game", "call and chat"). */
  area: string;
  children: ReactNode;
  /** Small inline fallback (the dock) instead of a full card. */
  compact?: boolean;
};

type State = { error: Error | null };

/**
 * Keeps one crashing part of the room (the game board, the dock) from taking the
 * whole room down. "Try again" remounts just that part.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Only the message and stack: never whole error objects, which can carry request details.
    console.error(`[${this.props.area}] crashed: ${error.message}`, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    const { area, compact } = this.props;
    return (
      <div
        role="alert"
        className={cn(
          "flex items-center gap-3 rounded-xl border border-destructive/40 bg-destructive/5 text-sm",
          compact
            ? "pointer-events-auto fixed right-4 bottom-4 z-40 px-3 py-2 shadow-lg"
            : "min-h-48 flex-col justify-center p-6 text-center",
        )}
      >
        <TriangleAlert className={cn("shrink-0 text-destructive", compact ? "size-4" : "size-8")} />
        <p className={cn(!compact && "max-w-sm")}>Something went wrong in {area}. The rest of the room still works.</p>
        <Button size="sm" variant="outline" onClick={() => this.setState({ error: null })}>
          <RotateCcw /> Try again
        </Button>
      </div>
    );
  }
}
