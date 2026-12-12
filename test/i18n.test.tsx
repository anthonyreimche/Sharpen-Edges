// Sharpen Edges in the interface's language (Safelight 3.2.11). Its text is
// keyed by the English: the panel reads it through api.i18n, and what it
// registers (the panel's title, Preferences ▸ Sharpen Edges) Safelight
// translates under the same keys. Every locale file translates every key the
// extension shows.

import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { activate, deactivate } from "../src/index";
import { SharpenEdgesPanel } from "../src/Panel";
import { React } from "../src/rt";
import manifest from "../safelight.json";
import { fakeApi } from "./support/fake-api";

const LOCALES = join(dirname(fileURLToPath(import.meta.url)), "..", "locales");
const locale = (code: string): Record<string, string> => JSON.parse(readFileSync(join(LOCALES, `${code}.json`), "utf8"));
const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

afterEach(() => {
  cleanup();
  deactivate();
});

/** Every key Sharpen Edges shows: what it registers, and what its panel asks
 *  for in the dock and in a mask. */
function shownKeys(): Set<string> {
  const keys = new Set<string>([manifest.name]);
  for (const maskId of [null, "m1"]) {
    const rig = fakeApi({}, { maskId });
    activate(rig.api);
    for (const p of rig.panels) keys.add(p.title);
    for (const s of rig.settingsSections) {
      if (s.title) keys.add(s.title);
      for (const f of s.fields) {
        keys.add(f.label);
        if (f.hint) keys.add(f.hint);
      }
    }
    render(<SharpenEdgesPanel />);
    cleanup();
    for (const k of rig.asked) keys.add(k);
    deactivate();
  }
  return keys;
}

describe("Sharpen Edges in other languages", () => {
  it("declares the languages it ships, and needs the Safelight that reads them", () => {
    const files = readdirSync(LOCALES).map((f) => f.replace(/\.json$/, "")).sort();
    expect([...manifest.languages.available].sort()).toEqual(files);
    expect(manifest.minAppVersion).toBe("3.2.11");
  });

  it("translates every key it shows, in every language, with the same placeholders", () => {
    const keys = [...shownKeys()].sort();
    for (const code of manifest.languages.available) {
      const table = locale(code);
      expect(keys.filter((k) => !(k in table)), `${code} is missing`).toEqual([]);
      expect(Object.keys(table).filter((k) => !keys.includes(k)), `${code} has unused`).toEqual([]);
      for (const k of keys) expect(placeholders(table[k]), `${code} ${k}`).toEqual(placeholders(k));
    }
  });

  it("labels its controls in the language in use, and keeps Undo's step names in English", () => {
    const fr = locale("fr");
    const rig = fakeApi({}, { language: "fr", messages: fr });
    activate(rig.api);
    const { container } = render(<SharpenEdgesPanel />);
    const sliders = rig.sliders(container);
    expect(sliders.map((s) => s.label)).toEqual([fr.Iterations, fr.Amount]);
    const toggles = [...container.querySelectorAll('input[type="checkbox"]')].map((el) => el.getAttribute("aria-label"));
    expect(toggles).toEqual([fr["Luminance only"], fr.Steady]);
    act(() => sliders[1].onChange(30));
    act(() => rig.sliders(container)[1].onCommit?.());
    expect(rig.commits).toEqual(["Sharpen Edges: amount"]);
  });
});
