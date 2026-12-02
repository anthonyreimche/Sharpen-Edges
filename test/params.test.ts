import { describe, expect, it } from "vitest";
import { DEFAULT_PARAMS, drawCount } from "../src/model";
import { bagPatch, qualified, readParams, rederivePatch, resetPatch } from "../src/params";

describe("the bag", () => {
  it("reads the defaults from an empty bag", () => {
    expect(readParams({})).toEqual(DEFAULT_PARAMS);
  });

  it("reads each key, clamped to the limits, whole iterations and amounts, and skips what has the wrong type", () => {
    expect(
      readParams({ [qualified("passes")]: 9, [qualified("amount")]: -4, [qualified("luminanceOnly")]: true, [qualified("steady")]: true }),
    ).toEqual({
      passes: 4,
      amount: 0,
      luminanceOnly: true,
      steady: true,
    });
    expect(readParams({ [qualified("passes")]: 2.6 }).passes).toBe(3);
    expect(readParams({ [qualified("amount")]: 12.5 }).amount).toBe(13);
    expect(
      readParams({ [qualified("amount")]: "50", [qualified("passes")]: Number.NaN, [qualified("luminanceOnly")]: 1, [qualified("steady")]: "on" }),
    ).toEqual(DEFAULT_PARAMS);
  });

  it("writes the edit with its draw count", () => {
    const p = { passes: 3, amount: 60, luminanceOnly: true, steady: true };
    expect(bagPatch(p)).toEqual({
      [qualified("passes")]: 3,
      [qualified("amount")]: 60,
      [qualified("luminanceOnly")]: true,
      [qualified("steady")]: true,
      [qualified("draws")]: drawCount(p),
    });
  });

  it("resets to an idle edit", () => {
    expect(resetPatch(false)[qualified("draws")]).toBe(0);
    expect(resetPatch(false)[qualified("amount")]).toBe(0);
  });

  // A photo edited before Steady existed holds no such key, and must render as it did.
  it("reads Steady as off where the bag has none", () => {
    expect(DEFAULT_PARAMS.steady).toBe(false);
    expect(readParams({ [qualified("amount")]: 40 }).steady).toBe(false);
  });

  it("resets Steady to the preference for new sharpening", () => {
    expect(resetPatch(true)[qualified("steady")]).toBe(true);
    expect(resetPatch(false)[qualified("steady")]).toBe(false);
  });
});

describe("re-deriving", () => {
  it("leaves a bag without the edit alone", () => {
    expect(rederivePatch({ "other.stage.key": 1 })).toBeNull();
  });

  it("leaves a consistent bag alone", () => {
    expect(rederivePatch(bagPatch({ ...DEFAULT_PARAMS, amount: 30 }))).toBeNull();
  });

  it("fixes the draw count of a bag that carried only the edit", () => {
    const bag = { [qualified("amount")]: 30, [qualified("passes")]: 4 };
    expect(rederivePatch(bag)).toEqual({ [qualified("draws")]: 4 });
  });

  it("fixes a bag that holds the derived draw count but no edit key", () => {
    expect(rederivePatch({ [qualified("draws")]: 3 })).toEqual({ [qualified("draws")]: 0 });
    expect(rederivePatch({ [qualified("draws")]: 0 })).toBeNull();
  });
});
