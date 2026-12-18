import { describe, expect, it } from "vitest";
import { createRateLimiter } from "./rate-limit.js";

/**
 * createRateLimiter is shared by the agent webhook and the router MCP. The
 * clock is passed explicitly (second argument), so the window is tested
 * without fake timers.
 */

describe("createRateLimiter", () => {
  it("allows up to the limit inside the window, then asks to wait", () => {
    const limit = createRateLimiter(3, 60_000);
    expect(limit("a", 0)).toBe(0);
    expect(limit("a", 1_000)).toBe(0);
    expect(limit("a", 2_000)).toBe(0);
    // Fourth call 10 s after the first: the first hit expires at 60 s, so 50 s to wait.
    expect(limit("a", 10_000)).toBe(50);
  });

  it("does not count refused calls (retrying while limited does not extend the wait)", () => {
    // Refused calls are not pushed: a caller hammering the endpoint must
    // still get through once the oldest allowed hit leaves the window.
    const limit = createRateLimiter(2, 10_000);
    limit("a", 0);
    limit("a", 1_000);
    for (let t = 2_000; t < 10_000; t += 500) expect(limit("a", t)).toBeGreaterThan(0);
    expect(limit("a", 10_000)).toBe(0); // hit at 0 expired (now - t < window is false)
  });

  it("slides: each hit expires on its own, not the whole window at once", () => {
    const limit = createRateLimiter(2, 10_000);
    expect(limit("a", 0)).toBe(0);
    expect(limit("a", 6_000)).toBe(0);
    expect(limit("a", 9_999)).toBe(1); // 1 ms left on the first hit -> rounded up to 1 s
    expect(limit("a", 10_000)).toBe(0); // first hit gone, second (6 s) still counts
    // Now hits at 6 s and 10 s: next slot at 16 s.
    expect(limit("a", 11_000)).toBe(5);
    expect(limit("a", 16_000)).toBe(0);
  });

  it("keeps a separate window per key", () => {
    // One busy agent / caller must not lock out another.
    const limit = createRateLimiter(1, 60_000);
    expect(limit("a", 0)).toBe(0);
    expect(limit("a", 1)).toBeGreaterThan(0);
    expect(limit("b", 1)).toBe(0);
    expect(limit("b", 2)).toBeGreaterThan(0);
    expect(limit("c", 2)).toBe(0);
  });

  it("separate limiters do not share state", () => {
    const one = createRateLimiter(1, 60_000);
    const two = createRateLimiter(1, 60_000);
    expect(one("k", 0)).toBe(0);
    expect(two("k", 0)).toBe(0);
  });

  it("rounds the wait up and never returns less than 1 second while limited", () => {
    // A 0 would read as "allowed"; Retry-After must be a positive integer.
    const limit = createRateLimiter(1, 1_500);
    expect(limit("a", 0)).toBe(0);
    expect(limit("a", 1)).toBe(2); // 1499 ms -> 2 s
    expect(limit("a", 1_499)).toBe(1); // 1 ms -> 1 s
    const sub = createRateLimiter(1, 100); // window shorter than a second
    expect(sub("a", 0)).toBe(0);
    expect(sub("a", 50)).toBe(1);
  });

  it("uses Date.now() when no time is given", () => {
    const limit = createRateLimiter(1, 60_000);
    expect(limit("a")).toBe(0);
    const wait = limit("a");
    expect(wait).toBeGreaterThanOrEqual(59);
    expect(wait).toBeLessThanOrEqual(60);
  });
});

describe("createRateLimiter: check without recording, and forgetting idle keys", () => {
  it("with record=false only checks: the call is not counted", () => {
    // The router checks every limit first and counts a call only when all
    // allow it, so a call refused by one limit uses no slot of the others.
    const limit = createRateLimiter(1, 1000);
    expect(limit("k", 0, false)).toBe(0);
    expect(limit("k", 0, false)).toBe(0);
    expect(limit("k", 0)).toBe(0);
    expect(limit("k", 0, false)).toBe(1);
  });

  it("forgets keys whose hits all expired once more than 1000 keys are held", () => {
    // Refusals are keyed by client address: without a sweep, a scan from many
    // addresses would grow the map for the life of the process. A key whose
    // window passed starts fresh either way; this checks a live key survives.
    const limit = createRateLimiter(1, 1000);
    for (let i = 0; i < 1001; i++) limit(`old-${i}`, 0);
    expect(limit("live", 5000)).toBe(0);
    for (let i = 0; i < 2; i++) limit(`new-${i}`, 5500);
    // "live" (hit at 5000, window 1000) is still counted after the sweep.
    expect(limit("live", 5600)).toBe(1);
  });
});
