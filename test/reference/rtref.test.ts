// The CPU transcription the GPU spec compares against, held to rawtherapee-cli:
// rawtherapee.json is RawTherapee 5.13's Sharpen Edges on a 64 x 48 scene (see
// its `about`), and the rest pin the behaviours the transcription must keep.

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { labToRgb, mlSharpen, rgbToLab, sharpenEdges, type EdgeParams, type RgbImage } from "./rtref";

interface Fixture {
  width: number;
  height: number;
  input: string;
  cases: { name: string; params: EdgeParams; output: string }[];
}

const fixture = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "rawtherapee.json"), "utf8")) as Fixture;

const floats = (b64: string) => {
  const bytes = Buffer.from(b64, "base64");
  return new Float32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 4);
};

const input: RgbImage = { width: fixture.width, height: fixture.height, data: floats(fixture.input) };

// RawTherapee reads the TIFF through its input profile, which moves the input
// by up to 1.75e-5 (the fixture's `about`). MLsharpen decides by strict
// comparisons between neighbours, so on a and b, where near-neutral pixels
// differ by a hair, that noise flips a branch here and there and the result
// differs there by up to a few 1e-3. Perturbing this transcription's own input
// by 1e-5 relative does the same (28 to 84 values off by more than 1e-4 of
// 9,216), so the bound is on how many values are off, not on the worst. The
// luminance channel has far fewer such pixels (4 to 7 of 9,216 under the same
// perturbation) but not none, so it gets a tighter count bound, not an exact one.
const AB_CASES = new Set(["default", "1 pass", "4 passes", "strength 100"]);

describe("the transcription", () => {
  it.each(fixture.cases.map((c) => [c.name, c] as const))("renders RawTherapee's output: %s", (name, c) => {
    const want = floats(c.output);
    const got = sharpenEdges(input, c.params).data;
    let worst = 0;
    let moved = 0;
    let off = 0;
    let sum = 0;
    for (let i = 0; i < want.length; i++) {
      const d = Math.abs(got[i] - want[i]);
      worst = Math.max(worst, d);
      moved = Math.max(moved, Math.abs(want[i] - input.data[i]));
      sum += d;
      if (d > 1e-4) off++;
    }
    expect(moved, "RawTherapee changed the scene").toBeGreaterThan(0.01);
    expect(sum / want.length).toBeLessThan(2e-5);
    if (AB_CASES.has(name)) {
      expect(off / want.length).toBeLessThan(0.01);
      expect(worst).toBeLessThan(2e-2);
    } else {
      expect(off / want.length).toBeLessThan(0.002);
      expect(worst).toBeLessThan(2e-2);
    }
  });

  // The scene has a patch brighter than L* 92, where the tool leaves L alone
  // (a and b still move), so that rule is pinned to rawtherapee-cli and not
  // only to this transcription.
  it.each(fixture.cases.map((c) => [c.name, c] as const))("leaves the lightness of the bright patch alone: %s", (_name, c) => {
    const before = rgbToLab(input);
    const after = rgbToLab({ ...input, data: floats(c.output) });
    const w = fixture.width;
    let bright = 0;
    let worst = 0;
    for (let y = 2; y < fixture.height - 2; y++) {
      for (let x = 2; x < w - 2; x++) {
        const k = y * w + x;
        if (before.L[k] / 327.68 < 92) continue;
        bright++;
        worst = Math.max(worst, Math.abs(after.L[k] - before.L[k]) / 327.68);
      }
    }
    expect(bright, "interior pixels at L* 92 and up").toBeGreaterThan(40);
    expect(worst).toBeLessThan(0.05);
  });
});

describe("the Lab round trip", () => {
  it("returns the input to float rounding", () => {
    const back = labToRgb(rgbToLab(input)).data;
    let worst = 0;
    for (let i = 0; i < back.length; i++) worst = Math.max(worst, Math.abs(back[i] - input.data[i]));
    expect(worst).toBeLessThan(5e-6);
  });

  it("puts a mid grey at L* 50 and neutral", () => {
    const grey: RgbImage = { width: 1, height: 1, data: new Float32Array([0.18418651, 0.18418651, 0.18418651]) };
    const lab = rgbToLab(grey);
    expect(lab.L[0] / 327.68).toBeCloseTo(50, 2);
    expect(Math.abs(lab.a[0] / 327.68)).toBeLessThan(0.05);
    expect(Math.abs(lab.b[0] / 327.68)).toBeLessThan(0.05);
  });
});

describe("MLsharpen", () => {
  const ramp = (w: number, h: number, fn: (x: number, y: number) => number) => {
    const lab = rgbToLab({ width: w, height: h, data: new Float32Array(3 * w * h) });
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) lab.L[y * w + x] = fn(x, y) * 327.68;
    return lab;
  };
  // A soft vertical edge from L* 20 to L* 70 over six pixels.
  const edge = () => ramp(24, 12, (x) => 20 + (50 * Math.min(Math.max(x - 9, 0), 6)) / 6);
  const params: EdgeParams = { passes: 2, amount: 100, luminanceOnly: true };

  it("does nothing at a amount of 0", () => {
    const lab = edge();
    const before = Float32Array.from(lab.L);
    mlSharpen(lab, { ...params, amount: 0 });
    expect(lab.L).toEqual(before);
  });

  it("firms up a soft edge: the foot gets darker and the shoulder brighter, within the edge's range", () => {
    const lab = edge();
    const before = Float32Array.from(lab.L);
    mlSharpen(lab, params);
    const row = 6 * 24;
    const steps = [...Array(24).keys()].map((x) => (lab.L[row + x] - before[row + x]) / 327.68);
    expect(Math.min(...steps)).toBeLessThan(-0.5);
    expect(Math.max(...steps)).toBeGreaterThan(0.5);
    for (let x = 0; x < 24; x++) {
      expect(lab.L[row + x] / 327.68).toBeGreaterThanOrEqual(19.99);
      expect(lab.L[row + x] / 327.68).toBeLessThanOrEqual(70.01);
    }
  });

  it("leaves the two outer rows and columns alone", () => {
    const lab = edge();
    const before = Float32Array.from(lab.L);
    mlSharpen(lab, params);
    for (let y = 0; y < 12; y++) {
      for (let x = 0; x < 24; x++) {
        if (x >= 2 && x < 22 && y >= 2 && y < 10) continue;
        expect(lab.L[y * 24 + x]).toBe(before[y * 24 + x]);
      }
    }
  });

  it("leaves a pixel of L* 92 or more alone", () => {
    const lab = ramp(24, 12, (x) => 85 + Math.min(Math.max(x - 9, 0), 6) * 3);
    const before = Float32Array.from(lab.L);
    mlSharpen(lab, params);
    for (let i = 0; i < before.length; i++) if (before[i] / 327.68 >= 92) expect(lab.L[i]).toBe(before[i]);
    expect(lab.L).not.toEqual(before);
  });

  it("leaves a and b alone when it is luminance only, and works on them otherwise", () => {
    const make = () => {
      const lab = edge();
      for (let y = 0; y < 12; y++) for (let x = 0; x < 24; x++) lab.a[y * 24 + x] = (x < 12 ? -30 : 30) * 327.68 * (1 + 0.1 * Math.sin(x));
      return lab;
    };
    const only = make();
    mlSharpen(only, params);
    expect(only.a).toEqual(make().a);
    const all = make();
    mlSharpen(all, { ...params, luminanceOnly: false });
    expect(all.a).not.toEqual(make().a);
  });

  it("works each channel from its own values, so L is the same with or without a and b", () => {
    const withAb = edge();
    for (let i = 0; i < withAb.a.length; i++) withAb.a[i] = ((i * 7919) % 61) * 327.68;
    const only = edge();
    mlSharpen(withAb, { ...params, luminanceOnly: false });
    mlSharpen(only, params);
    expect(withAb.L).toEqual(only.L);
  });

  it("reads a fresh copy of the channel each pass: one pass of two equals two runs of one", () => {
    const twice = edge();
    mlSharpen(twice, { ...params, passes: 2 });
    const stepwise = edge();
    mlSharpen(stepwise, { ...params, passes: 1 });
    mlSharpen(stepwise, { ...params, passes: 1 });
    expect(twice.L).toEqual(stepwise.L);
  });
});

// The strict tests switch a direction's pull on and off outright, so at a high
// amount over several passes a change elsewhere in the edit far smaller than a
// level can flip a noisy pixel by a tenth of the range. Steady eases each test
// in instead: the pull fades out toward the ends of the pixel's interval, the
// diagonal-damping weight and the L* 92 limit ramp in, and a side's weight is
// built from differences held off 0, so it never drops to 0 and swings the
// estimate to the far side.
describe("Steady", () => {
  const W = 96;
  const H = 96;
  const hash = (x: number, y: number, seed: number) => {
    const s = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const scene = (nudge: number) => {
    const lab = rgbToLab({ width: W, height: H, data: new Float32Array(3 * W * H) });
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const k = y * W + x;
        const L = (x < W / 2 ? 30 : 65) + 15 * Math.sin(y / 9) + 12 * (hash(x, y, 1) - 0.5) + nudge * (2 * hash(x, y, 2) - 1);
        lab.L[k] = Math.fround(L * 327.68);
      }
    }
    return lab;
  };
  const hard: EdgeParams = { passes: 4, amount: 100, luminanceOnly: true };
  const flicker = (steady: boolean) => {
    const before = scene(0);
    const after = scene(0.02);
    mlSharpen(before, { ...hard, steady });
    mlSharpen(after, { ...hard, steady });
    let over = 0;
    let worst = 0;
    for (let k = 0; k < before.L.length; k++) {
      const d = Math.abs(after.L[k] - before.L[k]) / 327.68;
      worst = Math.max(worst, d);
      if (d > 4) over++;
    }
    return { over, worst };
  };
  const sharpened = (steady: boolean) => {
    const lab = scene(0);
    const was = Float32Array.from(lab.L);
    mlSharpen(lab, { ...hard, steady });
    let sum = 0;
    for (let k = 0; k < was.length; k++) sum += Math.abs(lab.L[k] - was[k]) / 327.68;
    return sum / was.length;
  };

  it("is what the strict tests are not: a nudge of 0.02 L* flips pixels by more than 4 L* there", () => {
    expect(flicker(false).over).toBeGreaterThan(5);
  });

  it("moves no pixel by more than 4 L* for that nudge", () => {
    const { over, worst } = flicker(true);
    expect(over).toBe(0);
    expect(worst).toBeLessThan(4);
  });

  // A noisy, saturated blue (water in the light) and a global 1% contrast step,
  // as one step of an earlier slider makes. The step itself moves a value by
  // at most 0.6; what the sharpening adds to that is the flicker. Easing the
  // tests alone still leaves the weights steep: a side's weight goes to 0
  // wherever two of its neighbours happen to match, the diagonal weights are a
  // ratio of two near-zero differences on flat diagonals, and the third of the
  // amount ramped over a few hundredths of the axis ratio.
  describe("under a small change elsewhere in the edit", () => {
    const blue = (gain: number) => {
      const lab = rgbToLab({ width: W, height: H, data: new Float32Array(3 * W * H) });
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const k = y * W + x;
          const L = 45 + 10 * Math.sin(y / 9) + 16 * (hash(x, y, 1) - 0.5);
          lab.L[k] = Math.fround((50 + (L - 50) * gain) * 327.68);
          lab.a[k] = Math.fround((20 + 20 * (hash(x, y, 2) - 0.5)) * gain * 327.68);
          lab.b[k] = Math.fround((-60 + 20 * (hash(x, y, 3) - 0.5)) * gain * 327.68);
        }
      }
      return lab;
    };
    const overshoot = (steady: boolean) => {
      const before = blue(1);
      const after = blue(1.01);
      const step = { L: after.L.map((v, k) => v - before.L[k]), a: after.a.map((v, k) => v - before.a[k]), b: after.b.map((v, k) => v - before.b[k]) };
      mlSharpen(before, { ...hard, luminanceOnly: false, steady });
      mlSharpen(after, { ...hard, luminanceOnly: false, steady });
      let worst = 0;
      for (const ch of ["L", "a", "b"] as const) {
        for (let k = 0; k < W * H; k++) worst = Math.max(worst, Math.abs(after[ch][k] - before[ch][k] - step[ch][k]) / 327.68);
      }
      return worst;
    };

    it("flips pixels by several units with the strict tests", () => {
      expect(overshoot(false)).toBeGreaterThan(3);
    });

    it("moves no pixel's L*, a* or b* by more than half a unit beyond the step with Steady", () => {
      expect(overshoot(true)).toBeLessThan(0.5);
    });
  });

  it("still sharpens: at least half as much as the strict tests at the same amount", () => {
    expect(sharpened(true)).toBeGreaterThan(0.5 * sharpened(false));
  });

  it("is the strict result exactly while off", () => {
    const strict = scene(0);
    const off = scene(0);
    mlSharpen(strict, hard);
    mlSharpen(off, { ...hard, steady: false });
    expect(off.L).toEqual(strict.L);
  });

  it("still leaves a pixel of L* 92 or more, and the outer rows and columns, alone", () => {
    const lab = scene(0);
    for (let k = 0; k < lab.L.length; k++) if (k % 7 === 0) lab.L[k] = Math.fround(95 * 327.68);
    const was = Float32Array.from(lab.L);
    mlSharpen(lab, { ...hard, steady: true });
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const k = y * W + x;
        const inner = x >= 2 && x < W - 2 && y >= 2 && y < H - 2;
        if (!inner || was[k] / 327.68 >= 92) expect(lab.L[k]).toBe(was[k]);
      }
    }
  });
});
