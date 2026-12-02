// What the README promises, held to what the app does: a real-app check found
// three claims that went further than the render.

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const readme = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "README.md"), "utf8").replace(/\s+/g, " ");

describe("the README", () => {
  // With Steady on, a one-step change elsewhere still moves a few noisy pixels.
  it("says Steady flips fewer pixels, not none", () => {
    expect(readme).not.toMatch(/With it on they don't/);
    expect(readme).toMatch(/With it on, far fewer pixels flip/);
  });

  // Masking's per-mask Reset writes every owned key's declared default, Steady
  // off among them, and the extension can't tell it from a user's own change.
  it("names the mask Reset as the exception to the Steady preference", () => {
    expect(readme).toMatch(/a mask's own Reset in the Masking panel turns Steady off/);
  });

  // The passes hand on a change of exactly 0 there, but a full-size export
  // still differs by a level in one channel at a few of those pixels.
  it("doesn't promise the outer rows and columns come out unchanged", () => {
    expect(readme).not.toMatch(/never changed/);
    expect(readme).not.toMatch(/comes out exactly as it went in/);
  });
});
