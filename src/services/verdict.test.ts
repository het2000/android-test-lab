import { describe, expect, it } from "vitest";
import { getVerdict } from "./verdict";

describe("local launch-time comparison", () => {
  it("recalculates delta and verdict when switching pedal modes", () => {
    const factory = getVerdict(7.3, 12.5);
    const launchControl = getVerdict(7.3, 6.9);
    expect(factory.delta).toBe(-5.2);
    expect(factory.tone).toBe("win");
    expect(launchControl.delta).toBe(0.4);
    expect(launchControl.tone).toBe("lose");
  });
});
