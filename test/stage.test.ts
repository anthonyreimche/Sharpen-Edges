// The stage contract the host relies on, and what a draw may cost. Unit tests
// can't run GLSL; the GPU spec (test/gpu) renders it.

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { INLINE_GLSL, MAX_TAPS_PER_DRAW, PASS_GLSL, PASS_HELPERS, SHARED_HELPERS, glslLiteral } from "../src/glsl";
import { MAX_DRAWS, TAPS } from "../src/model";
import { EDIT_KEYS, qualified } from "../src/params";
import { INLINE_KEYS, PASS_KEYS, edgesStage } from "../src/stage";

const stage = edgesStage();

/** The text just before a helper's name where the helper is defined rather than called. */
const DEFINITION = /\b(?:float|int|bool|void|[biu]?vec[234])\s+$/;

/** Each se* helper the source defines, with its parameter count. */
function helperArity(source: string): Map<string, number> {
  const out = new Map<string, number>();
  for (const m of source.matchAll(/(?:float|int|bool|void|[biu]?vec[234])\s+(se\w+)\(([^)]*)\)\s*\{/g)) {
    out.set(m[1], m[2].trim() === "" ? 0 : m[2].split(",").length);
  }
  return out;
}

/** The argument count of every call to `name` in `source`, counting only the call's own commas. */
function callArities(source: string, name: string): number[] {
  const out: number[] = [];
  for (const m of source.matchAll(new RegExp(`\\b${name}\\(`, "g"))) {
    const start = m.index + m[0].length;
    if (DEFINITION.test(source.slice(Math.max(0, m.index - 16), m.index))) continue;
    let depth = 1;
    let commas = 0;
    let empty = true;
    for (let i = start; depth > 0; i++) {
      const ch = source[i];
      if (ch === "(") depth++;
      else if (ch === ")") depth--;
      else if (ch === "," && depth === 1) commas++;
      if (depth > 0 && !/\s/.test(ch)) empty = false;
    }
    out.push(empty ? 0 : commas + 1);
  }
  return out;
}

describe("the stage", () => {
  it("reads the edited image in linear Rec.709, the working matrix the Lab maths is defined on", () => {
    expect(stage).toMatchObject({ phase: "display-adjust", reads: "current", space: { encoding: "linear", primaries: "rec709" } });
  });

  it("sits after the impulse denoise and before the microcontrast and the sharpening", () => {
    expect(stage.priority).toBe(120);
  });

  it("runs one four-channel pass (L* hi, L* lo, a*, b*) for as many draws as the bag says", () => {
    expect(stage.passes).toHaveLength(1);
    expect(stage.passes?.[0].channels).toBe(4);
    expect(stage.passes?.[0].iterations).toEqual({ key: "draws", max: MAX_DRAWS });
  });

  it("declares every edit key in the stage's inline uniforms, where presets and paste look for them", () => {
    const pass = stage.passes?.[0].uniforms?.map((u) => u.key) ?? [];
    const inline = stage.uniforms.map((u) => u.key);
    expect(pass).toEqual([...PASS_KEYS]);
    expect([...inline].sort()).toEqual([...EDIT_KEYS, "draws"].sort());
    for (const key of pass) expect(inline).toContain(key);
    expect([...pass, ...INLINE_KEYS].sort()).toEqual([...EDIT_KEYS].sort());
  });

  it("labels the uniforms as the panel does", () => {
    const labels = Object.fromEntries(stage.uniforms.map((u) => [u.key, u.label]));
    expect(labels).toMatchObject({ passes: "Iterations", amount: "Amount", luminanceOnly: "Luminance only", steady: "Steady" });
  });

  it("is dormant while the amount is 0", () => {
    expect(stage.dormantWhen).toEqual({ amount: 0 });
  });

  it("splits the carried state into a half and its remainder, and carries a pixel it leaves alone unchanged", () => {
    expect(PASS_GLSL).toContain("uPassIndex == uPassCount - 1");
    expect(PASS_GLSL).toContain("float hi = seHalfRound(state.x);");
    expect(PASS_GLSL).toContain("vec3 state = held + (result - own) / 100.0;");
  });

  // The image the passes read (the host's "current" texture) is not always the
  // pixel the inline gets: a lens's vignetting measured before its distortion
  // warp, or a pass texture sampled at another scale, put a gap between them.
  // Only the change the passes made may reach the output.
  it("hands the inline the change the passes made, measured on the last draw from the stage's own input", () => {
    expect(PASS_GLSL).toContain("seCarry(seLab(fetchInput(px)) / 100.0)");
    expect(PASS_GLSL).toContain("c = vec4(held - start + (result - own) / 100.0, 0.0);");
  });

  it("adds that change to the live pixel's own Lab, so a pixel the passes left alone comes out exactly as it went in", () => {
    expect(INLINE_GLSL).toContain("vec3 lab = seLab(c);");
    expect(INLINE_GLSL).toContain("c += seRgb(lab + stageResult * 100.0) - seRgb(lab);");
    expect(INLINE_GLSL).not.toMatch(/seStored|seHalf/);
  });

  // The stage reads unclipped linear Rec.709, where a deep blue outside the
  // gamut (red below 0) can have an L* below 0. RawTherapee writes abs(L),
  // which turns such a pixel's L* positive at any amount above 0. Its estimate
  // is a blend of the pixel and its neighbours, so where all of them are 0 or
  // more the abs changes nothing, and dropping it only matters below 0.
  it("writes the sharpened L* as it is, so a pixel with an L* below 0 is not flipped bright at any amount", () => {
    expect(PASS_GLSL).toContain("if (own.x < 92.0) result.x = steady ? seIntp(smoothstep(90.0, 92.0, own.x), own.x, l) : l;");
    expect(PASS_GLSL).not.toMatch(/abs\(l\)/);
  });

  // The strict tests switch a direction's pull, the third of the amount on
  // near-flat axes and the L* 92 limit on and off outright, so a change far
  // under a level elsewhere in the edit can flip a noisy pixel by a tenth of
  // the range at a high amount over several iterations. Steady eases each one
  // in; the transcription's Steady (test/reference) is held to the same
  // arithmetic, and the GPU spec holds this shader to the transcription.
  describe("Steady", () => {
    it("is a per-photo switch the pass reads, off by default so an edit made before it renders as it did", () => {
      const pass = stage.passes?.[0].uniforms?.find((u) => u.key === "steady");
      expect(pass).toMatchObject({ glslType: "bool", default: false });
      expect(PASS_KEYS).toContain("steady");
    });

    it("hands the switch to each channel's edge estimate", () => {
      expect(PASS_GLSL.match(/seEdge\([^;]*, am, am3, steady\)/g)).toHaveLength(3);
      expect(PASS_HELPERS).toMatch(/float seEdge\([^)]*float strength, float strengthBy3, bool eased\)/);
    });

    it("weighs a side by differences held off 0, at half the strict weight's power, and fades the pull out toward either end of the pixel's interval", () => {
      expect(PASS_HELPERS).toContain("float seSoft(float x) { return sqrt(x * x + 1.0); }");
      expect(PASS_HELPERS).toContain(
        "return sqrt(seSoft(s2 - s)) * seSoft(s - v) * seSoft(s - p1) * seSoft(s - p2) * sqrt(sqrt(seSoft(s - q1) * seSoft(s - q2)));",
      );
      expect(PASS_HELPERS).toContain("float u = min(abs(v - a), abs(v - b)) / abs(a - b);");
      expect(PASS_HELPERS).toContain("return seIntp(smoothstep(0.0, 0.5, u), estimate, v);");
    });

    it("keeps the strict tests as they are while off", () => {
      expect(PASS_HELPERS).toContain("if (!(difA > 0.0)) return v;");
      expect(PASS_HELPERS).toContain("if (!(difB > 0.0)) return v;");
      expect(PASS_HELPERS).toContain("if (!(difA + difB > 0.0)) return v;");
    });

    it("lifts both diagonal differences by 1 before their ratio, so two flat diagonals don't swing it", () => {
      expect(PASS_HELPERS).toContain("float lift = eased ? 1.0 : 0.0;");
      expect(PASS_HELPERS).toContain("float wD1 = 0.001 + abs(SE - NW) * s + lift;");
      expect(PASS_HELPERS).toContain("float wD2 = 0.001 + abs(SW - NE) * s + lift;");
    });

    it("ramps the third of the amount in and out across the strict test's ratios of 0.05 and 0.45", () => {
      expect(PASS_HELPERS).toContain("smoothstep(0.0, 0.1, ratio) * (1.0 - smoothstep(0.35, 0.55, ratio))");
      expect(PASS_HELPERS).toContain("float weight = lo > 0.05 * hi ? (lo < 0.45 * hi ? strengthBy3 : strength) : strength;");
    });
  });

  it("holds the amount to 0 to 100, as the panel shows it, whatever a bag carries", () => {
    expect(PASS_GLSL).toContain("float pct = clamp(amount, 0.0, 100.0);");
    expect(PASS_GLSL).not.toMatch(/\bamount \//);
  });

  it("changes nothing until the pass has drawn", () => {
    expect(INLINE_GLSL.trim().startsWith("if (draws > 0) {")).toBe(true);
  });

  it("can run inside masks", () => {
    expect(stage.mask).toEqual({ maskable: true });
  });

  it("declares no helper variable or parameter under a uniform's key, which the host rewrites at identifier boundaries", () => {
    const keys = [...stage.uniforms, ...(stage.passes?.[0].uniforms ?? [])].map((u) => u.key).join("|");
    const declared = new RegExp(`\\b(?:float|int|bool|[biu]?vec[234])\\s+(?:${keys})\\b`);
    for (const helpers of [PASS_HELPERS, SHARED_HELPERS]) expect(helpers).not.toMatch(declared);
  });

  it("has uniforms of the right type", () => {
    const type = (key: string) => [...stage.uniforms, ...(stage.passes?.[0].uniforms ?? [])].find((u) => u.key === key)?.glslType;
    expect(type("passes")).toBe("int");
    expect(type("amount")).toBe("float");
    expect(type("luminanceOnly")).toBe("bool");
    expect(type("steady")).toBe("bool");
    expect(type("draws")).toBe("int");
  });
});

describe("a draw's cost", () => {
  it("reads the 17 texels of the algorithm's stencil, the axes and diagonals out to 2 pixels, and the pixel's input on the last draw", () => {
    expect(MAX_TAPS_PER_DRAW).toBe(18);
    expect(TAPS).toHaveLength(17);
    const stencil = new Set<string>();
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (dx === 0 || dy === 0 || Math.abs(dx) === Math.abs(dy)) stencil.add(`${dx},${dy}`);
    expect(new Set(TAPS.map(([dx, dy]) => `${dx},${dy}`))).toEqual(stencil);
  });

  it("fetches each of those texels once, by name, and nowhere else", () => {
    const fetches = PASS_GLSL.match(/seTap\(/g) ?? [];
    expect(fetches).toHaveLength(TAPS.length);
    expect(PASS_GLSL).not.toMatch(/readPrev\(|fetchPrev4\(|texelFetch\(|texture\(/);
    expect(PASS_GLSL.match(/\bfetchInput\(/g)).toHaveLength(1);
    expect(PASS_HELPERS).not.toMatch(/readPrev\(/);
    expect(PASS_HELPERS.match(/fetchPrev4\(/g)).toHaveLength(1);
  });

  it("lists the stencil in the shader in the order the model does", () => {
    TAPS.forEach(([dx, dy], k) => expect(PASS_GLSL).toContain(`vec3 t${k} = seTap(px + ivec2(${dx}, ${dy}));`));
  });

  it("converts a texel to Lab only on the first draw, where the input is still RGB", () => {
    expect(PASS_HELPERS).toMatch(/uPassIndex == 0 \? seLab\(s\.rgb\)/);
  });

  it("draws the whole frame: no region, no discard", () => {
    expect(stage.passes?.[0].region).toBeUndefined();
    expect(PASS_GLSL).not.toContain("discard");
  });

  // A call with the wrong argument count fails the whole stage's compile, and
  // the host then turns the stage off with only a console line to show for it.
  it("calls each of its own helpers with as many arguments as the helper takes", () => {
    const source = PASS_HELPERS + PASS_GLSL + INLINE_GLSL;
    const arity = helperArity(source);
    expect(arity.get("seCandidate")).toBe(11);
    for (const [name, count] of arity) {
      const calls = callArities(source, name);
      expect(calls.length, `${name} is called`).toBeGreaterThan(0);
      for (const args of calls) expect(args, `a call to ${name}`).toBe(count);
    }
  });

  it("names no GLSL built-in as a variable", () => {
    for (const name of ["step", "smooth", "filter", "active", "input", "output", "sample"]) {
      expect(PASS_HELPERS + PASS_GLSL + SHARED_HELPERS).not.toMatch(new RegExp(`\\b(int|float|vec2|vec3|ivec2)\\s+${name}\\b`));
    }
  });

  it("writes float literals GLSL ES accepts", () => {
    expect(glslLiteral(1)).toBe("1.0");
    expect(glslLiteral(0.9642)).toBe("0.9642");
    expect(glslLiteral(1 / 3)).toBe("0.3333333333");
    expect(glslLiteral(2 ** -16)).toContain(".");
    expect(PASS_HELPERS + SHARED_HELPERS).not.toMatch(/[^\w.]\d+e-?\d/);
  });
});

describe("the manifest", () => {
  const manifest: { minAppVersion: string } = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "safelight.json"), "utf8"));
  const parts = (v: string) => v.split(".").map(Number);
  const atLeast = (v: string, floor: string) => {
    const [a, b] = [parts(v), parts(floor)];
    for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i];
    return true;
  };

  it("asks for Safelight 3.2.3, the first core whose passes can fetch the stage's input on any draw", () => {
    expect(PASS_GLSL).toMatch(/\bfetchInput\(/);
    expect(atLeast(manifest.minAppVersion, "3.2.3")).toBe(true);
  });
});

describe("what History counts", () => {
  it("flags the draw count as computed, so a commit of one edit key stays one change", () => {
    const draws = stage.uniforms?.find((u) => u.key === "draws");
    expect(draws?.computed).toBe(true);
    for (const key of EDIT_KEYS) expect(stage.uniforms?.find((u) => u.key === key)?.computed).toBeUndefined();
  });
});

describe("computed values for a photo never opened in Develop", () => {
  it("works the draw count out from the edit keys alone", async () => {
    const paramBag = { [qualified("passes")]: 3, [qualified("amount")]: 40 };
    const input = { photo: {} as never, paramBag, sourceSize: { width: 1, height: 1 }, readSourceSample: async () => null };
    expect(await edgesStage().computeUniforms?.(input)).toEqual({ draws: 3 });
    expect(await edgesStage().computeUniforms?.({ ...input, paramBag: { ...paramBag, [qualified("amount")]: 0 } })).toEqual({ draws: 0 });
  });
});
