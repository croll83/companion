import { describe, it, expect } from "vitest";
import { nextRefusalFallback, normalizeModelId, REFUSAL_CHAIN } from "./refusal-fallback.js";

describe("refusal fallback chain", () => {
  it("walks Fable 5.2 → Opus 5.6 → Opus 4.8, one step per refusal", () => {
    expect(REFUSAL_CHAIN[0]).toBe("claude-fable-5-2");
    expect(nextRefusalFallback("claude-fable-5-2")).toBe("claude-opus-5-6");
    expect(nextRefusalFallback("claude-opus-5-6")).toBe("claude-opus-4-8");
    // Opus 5 left the picker, so the chain no longer offers it as a step.
    expect(REFUSAL_CHAIN).not.toContain("claude-opus-5");
  });

  it("stops when the last resort itself refuses", () => {
    expect(nextRefusalFallback("claude-opus-4-8")).toBeNull();
  });

  // Sessions still on Fable 5.1 or 5 take the same next step as Fable 5.2.
  it("treats an older Fable like the current one", () => {
    expect(nextRefusalFallback("claude-fable-5")).toBe("claude-opus-5-6");
    expect(nextRefusalFallback("claude-fable-5-1")).toBe("claude-opus-5-6");
  });

  // Opus 5.6 replaced Opus 5.5 as the middle step: a session still on 5.5 that
  // refuses moves on to the last resort, not sideways to 5.6.
  it("treats Opus 5.5 like the Opus step that replaced it", () => {
    expect(nextRefusalFallback("claude-opus-5-5")).toBe("claude-opus-4-8");
    expect(REFUSAL_CHAIN).not.toContain("claude-opus-5-5");
  });

  it("sends a model outside the chain to the last resort, as before", () => {
    expect(nextRefusalFallback("claude-sonnet-5")).toBe("claude-opus-4-8");
    // Sessions still running on the retired Opus 5 fall back to the last resort.
    expect(nextRefusalFallback("claude-opus-5")).toBe("claude-opus-4-8");
    expect(nextRefusalFallback("claude-haiku-5-5")).toBe("claude-opus-4-8");
    expect(nextRefusalFallback("claude-opus-4-6")).toBe("claude-opus-4-8");
    expect(nextRefusalFallback(undefined)).toBe("claude-opus-4-8");
  });

  it("never offers the model that just refused", () => {
    for (const model of REFUSAL_CHAIN) {
      expect(nextRefusalFallback(model)).not.toBe(model);
    }
  });

  it("reads ids as responses report them, not as the picker writes them", () => {
    expect(nextRefusalFallback("claude-opus-5-5[1m]")).toBe("claude-opus-4-8");
    expect(nextRefusalFallback("claude-opus-5-6[1m]")).toBe("claude-opus-4-8");
    expect(nextRefusalFallback("claude-fable-5-1[1m]")).toBe("claude-opus-5-6");
    expect(nextRefusalFallback("claude-opus-5-20260401")).toBe("claude-opus-4-8");
  });

  it("does not confuse Opus 5 with Opus 5.5", () => {
    // Prefix matching would read a 5.5 refusal as a 5 refusal and skip a step.
    expect(normalizeModelId("claude-opus-5-5")).toBe("claude-opus-5-5");
    expect(normalizeModelId("claude-opus-5-6")).toBe("claude-opus-5-6");
    expect(normalizeModelId("claude-opus-5-5[1m]")).toBe("claude-opus-5-5");
    expect(normalizeModelId("claude-opus-5-20260401")).toBe("claude-opus-5");
  });
});
