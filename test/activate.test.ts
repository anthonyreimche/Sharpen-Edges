import { describe, expect, it } from "vitest";
import { PANEL_ID, activate, deactivate } from "../src/index";
import { STAGE_ID, qualified } from "../src/params";
import { fakeApi } from "./support/fake-api";

describe("activate", () => {
  it("registers the stage and a panel that also edits masks", () => {
    const rig = fakeApi();
    activate(rig.api);
    expect(rig.stages.map((s) => s.id)).toEqual([STAGE_ID]);
    expect(rig.panels.map((p) => p.id)).toEqual([PANEL_ID]);
    expect(rig.panels[0].mask?.owns).toEqual([
      qualified("passes"),
      qualified("amount"),
      qualified("luminanceOnly"),
      qualified("steady"),
      qualified("draws"),
    ]);
    deactivate();
  });

  it("registers a preference for starting new sharpening with Steady, off as it was", () => {
    const rig = fakeApi();
    activate(rig.api);
    expect(rig.settingsSections).toHaveLength(1);
    expect(rig.settingsSections[0].fields).toEqual([expect.objectContaining({ key: "steadyByDefault", type: "boolean", default: false })]);
    deactivate();
  });

  it("describes Steady in the preference as flipping fewer pixels, not none", () => {
    const rig = fakeApi();
    activate(rig.api);
    const hint = rig.settingsSections[0].fields[0].hint ?? "";
    expect(hint).not.toMatch(/can't|cannot|won't|never/);
    expect(hint).toMatch(/fewer/);
    deactivate();
  });

  it("resets Steady to that preference", () => {
    const rig = fakeApi({ [qualified("amount")]: 40, [qualified("steady")]: false }, { settings: { steadyByDefault: true } });
    activate(rig.api);
    rig.panels[0].onReset?.();
    expect(rig.params()[qualified("steady")]).toBe(true);
    deactivate();
  });

  it("resets the edit in one undo step", () => {
    const rig = fakeApi({ [qualified("amount")]: 40, [qualified("draws")]: 2 });
    activate(rig.api);
    rig.panels[0].onReset?.();
    expect(rig.params()[qualified("amount")]).toBe(0);
    expect(rig.params()[qualified("draws")]).toBe(0);
    expect(rig.commits).toEqual(["Sharpen Edges reset"]);
    deactivate();
  });

  it("re-derives the draw count of a pasted edit", () => {
    const rig = fakeApi();
    activate(rig.api);
    rig.replace({ [qualified("amount")]: 50, [qualified("passes")]: 3 });
    expect(rig.params()[qualified("draws")]).toBe(3);
    deactivate();
  });

  it("re-derives a mask's", () => {
    const rig = fakeApi();
    activate(rig.api);
    rig.setMasks([{ id: "m1", bag: { [qualified("amount")]: 50 } }]);
    expect(rig.maskBag("m1")?.[qualified("draws")]).toBe(2);
    deactivate();
  });

  // Adding the panel to a mask (and the Masking panel's Reset) writes every
  // owned key's declared default, Steady's false among them. Left there, a mask
  // would never show the preference that a photo not yet sharpened shows.
  describe("a mask the Masking panel just gave the sharpening", () => {
    const seeded = {
      [qualified("passes")]: 2,
      [qualified("amount")]: 0,
      [qualified("luminanceOnly")]: false,
      [qualified("steady")]: false,
      [qualified("draws")]: 0,
    };
    const seed = (rig: ReturnType<typeof fakeApi>, id: string, bag: Record<string, unknown>) =>
      rig.api.stores.useDevelopStore.getState().updateMaskBag(id, bag);

    it("leaves Steady unset, for the panel to show the preference and the first change to write it", () => {
      const rig = fakeApi();
      activate(rig.api);
      rig.setMasks([{ id: "m1" }]);
      seed(rig, "m1", seeded);
      expect(rig.maskBag("m1")).toEqual({ ...seeded, [qualified("steady")]: undefined });
      expect(qualified("steady") in (rig.maskBag("m1") ?? {})).toBe(false);
      deactivate();
    });

    it("keeps a Steady switched off afterwards, before any sharpening", () => {
      const rig = fakeApi();
      activate(rig.api);
      rig.setMasks([{ id: "m1" }]);
      seed(rig, "m1", seeded);
      seed(rig, "m1", { [qualified("steady")]: false });
      expect(rig.maskBag("m1")?.[qualified("steady")]).toBe(false);
      deactivate();
    });

    it("keeps the Steady a mask's sharpening already holds", () => {
      const rig = fakeApi();
      activate(rig.api);
      rig.setMasks([{ id: "m1", bag: { [qualified("amount")]: 40, [qualified("steady")]: false, [qualified("draws")]: 2 } }]);
      seed(rig, "m1", { [qualified("amount")]: 0, [qualified("draws")]: 0 });
      expect(rig.maskBag("m1")?.[qualified("steady")]).toBe(false);
      deactivate();
    });
  });

  it("stops re-deriving once deactivated", () => {
    const rig = fakeApi();
    activate(rig.api);
    deactivate();
    rig.replace({ [qualified("amount")]: 50 });
    expect(rig.params()[qualified("draws")]).toBeUndefined();
  });
});
