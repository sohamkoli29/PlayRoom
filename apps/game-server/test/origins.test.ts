import { describe, expect, it } from "vitest";
import { parseClientOrigins } from "../src/lib/origins.ts";

describe("parseClientOrigins", () => {
  it("accepts a comma-separated list and trims spaces and trailing slashes", () => {
    expect(parseClientOrigins(" https://playroom.vercel.app/ , http://localhost:3000")).toEqual([
      "https://playroom.vercel.app",
      "http://localhost:3000",
    ]);
  });

  it("accepts a single origin and drops empty entries and duplicates", () => {
    expect(parseClientOrigins("https://a.vercel.app,,https://a.vercel.app,")).toEqual(["https://a.vercel.app"]);
  });

  it("rejects paths, bare hosts and other schemes", () => {
    expect(() => parseClientOrigins("https://a.vercel.app/games")).toThrow(/no path/);
    expect(() => parseClientOrigins("a.vercel.app")).toThrow(/not a URL/);
    expect(() => parseClientOrigins("wss://a.vercel.app")).toThrow();
    expect(() => parseClientOrigins(" , ")).toThrow(/no origins/);
  });
});
