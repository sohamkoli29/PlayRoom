import { beforeEach, describe, expect, it } from "vitest";
import { defaultDockPrefs } from "@/lib/dock-prefs";
import { isPinned, useDockStore } from "./dock-store";

const store = () => useDockStore.getState();

describe("dock pin defaults", () => {
  beforeEach(() => {
    useDockStore.setState({ prefs: defaultDockPrefs(), phase: "lobby", open: null, expanded: false });
  });

  it("follows the phase until the player changes a panel", () => {
    const prefs = defaultDockPrefs();
    expect(isPinned(prefs, "lobby", "call")).toBe(true);
    expect(isPinned(prefs, "lobby", "chat")).toBe(true);
    expect(isPinned(prefs, "playing", "call")).toBe(false);
    expect(isPinned(prefs, "playing", "chat")).toBe(false);
    expect(isPinned(prefs, "results", "call")).toBe(true);
    expect(isPinned(prefs, "results", "chat")).toBe(false);
  });

  it("lets the player's own choice win in every phase", () => {
    store().setPinned("chat", true);
    expect(isPinned(store().prefs, "playing", "chat")).toBe(true);
    store().setPinned("call", false);
    expect(isPinned(store().prefs, "lobby", "call")).toBe(false);
  });

  it("keeps one unpinned panel open at a time", () => {
    store().setPhase("playing");
    store().openPanel("call");
    expect(store().open).toBe("call");
    store().openPanel("chat");
    expect(store().open).toBe("chat");
  });

  it("doesn't open a pinned panel as a popover, unless forced (phone sheet)", () => {
    store().openPanel("chat");
    expect(store().open).toBeNull();
    store().openPanel("chat", true);
    expect(store().open).toBe("chat");
  });

  it("collapses the bubble and closes the popover when the phase changes", () => {
    store().setPhase("playing");
    store().setExpanded(true);
    store().openPanel("call");
    store().setPhase("results");
    expect(store().expanded).toBe(false);
    expect(store().open).toBeNull();
  });
});
