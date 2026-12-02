// The param-bag contract. The edit is the tool's own params under the stage's
// qualified keys; the shaders do the arithmetic. One derived key, `draws`, is
// the pass's draw count: 0 while the edit changes nothing, so an untouched
// photo never runs the pass.

import { DEFAULT_PARAMS, RANGES, drawCount, type Params } from "./model";

export const EXT_ID = "sharpen-edges";
export const STAGE_ID = `${EXT_ID}.edges`;

export type EditKey = keyof Params;
export const EDIT_KEYS: readonly EditKey[] = ["passes", "amount", "luminanceOnly", "steady"];
export const DRAWS_KEY = "draws" as const;

export const qualified = (key: EditKey | typeof DRAWS_KEY): string => `${STAGE_ID}.${key}`;

type Bag = Readonly<Record<string, unknown>>;
type Patch = Record<string, number | boolean>;

/** A value for `key` as the slider shows it: whole, and inside its range (a typed value can fall outside). */
export const inRange = (key: "passes" | "amount", v: number): number =>
  Math.round(Math.min(Math.max(v, RANGES[key].min), RANGES[key].max));

/** `bag` is the host's untyped per-photo bag; a missing or mistyped value reads as the default. */
export function readParams(bag: Bag): Params {
  const out = { ...DEFAULT_PARAMS };
  const passes = bag[qualified("passes")];
  if (typeof passes === "number" && Number.isFinite(passes)) out.passes = inRange("passes", passes);
  const amount = bag[qualified("amount")];
  if (typeof amount === "number" && Number.isFinite(amount)) out.amount = inRange("amount", amount);
  const luminanceOnly = bag[qualified("luminanceOnly")];
  if (typeof luminanceOnly === "boolean") out.luminanceOnly = luminanceOnly;
  const steady = bag[qualified("steady")];
  if (typeof steady === "boolean") out.steady = steady;
  return out;
}

/** The edit and its draw count. */
export function bagPatch(p: Params): Patch {
  return {
    [qualified("passes")]: p.passes,
    [qualified("amount")]: p.amount,
    [qualified("luminanceOnly")]: p.luminanceOnly,
    [qualified("steady")]: p.steady,
    [qualified(DRAWS_KEY)]: drawCount(p),
  };
}

/** The draw count the bag's edit needs, when the bag holds a different one. */
export function rederivePatch(bag: Bag): Patch | null {
  if (!EDIT_KEYS.some((key) => qualified(key) in bag) && !(qualified(DRAWS_KEY) in bag)) return null;
  const draws = drawCount(readParams(bag));
  return bag[qualified(DRAWS_KEY)] === draws ? null : { [qualified(DRAWS_KEY)]: draws };
}

/** An idle edit, Steady as the preference starts new sharpening. */
export const resetPatch = (steady: boolean = DEFAULT_PARAMS.steady): Patch => bagPatch({ ...DEFAULT_PARAMS, steady });

/**
 * What to take out of a mask's bag the Masking panel has just seeded: adding
 * the panel writes every owned key's declared default, and a seeded Steady
 * would hide the preference. Seeded means the bag before held none of the
 * edit, and the edit now is idle with Steady at its declared default. An
 * undefined value deletes the key.
 */
export function seededSteadyPatch(prev: Bag | undefined, bag: Bag): Record<string, undefined> | null {
  if (prev && EDIT_KEYS.some((key) => qualified(key) in prev)) return null;
  if (bag[qualified("steady")] !== DEFAULT_PARAMS.steady || readParams(bag).amount !== 0) return null;
  return { [qualified("steady")]: undefined };
}

/** The extension's preference: whether sharpening a photo or mask for the first time starts with Steady on. */
export const STEADY_PREFERENCE = "steadyByDefault";

/**
 * Steady as the panel shows it: the bag's own value, else the preference while
 * the edit has not sharpened yet. An edit sharpened before Steady existed holds
 * no value and stays off, so it renders as it did.
 */
export function shownSteady(bag: Bag, preferred: boolean): boolean {
  if (typeof bag[qualified("steady")] === "boolean") return readParams(bag).steady;
  return readParams(bag).amount === 0 && preferred;
}
