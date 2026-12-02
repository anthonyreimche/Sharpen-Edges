import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { activate } from "../src/index";
import { SharpenEdgesPanel } from "../src/Panel";
import { qualified } from "../src/params";
import { React } from "../src/rt";
import { fakeApi } from "./support/fake-api";

function setup(params: Record<string, unknown> = {}, maskId: string | null = null, settings: Record<string, unknown> = {}) {
  const rig = fakeApi(params, { maskId, settings });
  activate(rig.api);
  const view = render(<SharpenEdgesPanel />);
  const slider = (label: string) => {
    const found = rig.sliders(view.container).find((s) => s.label === label);
    if (!found) throw new Error(`no slider ${label}`);
    return found;
  };
  const toggle = (label = "Luminance only") => view.container.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`);
  return { rig, view, slider, toggle };
}

afterEach(cleanup);

describe("the panel", () => {
  it("has Iterations, Amount, Luminance only and Steady, in that order", () => {
    const { rig, view } = setup();
    expect(rig.sliders(view.container).map((s) => s.label)).toEqual(["Iterations", "Amount"]);
    const toggles = [...view.container.querySelectorAll('input[type="checkbox"]')].map((el) => el.getAttribute("aria-label"));
    expect(toggles).toEqual(["Luminance only", "Steady"]);
  });

  it("shows the limits and defaults: 1 to 4 iterations, an amount of 0 to 100, off", () => {
    const { slider, toggle } = setup();
    expect(slider("Iterations")).toMatchObject({ value: 2, min: 1, max: 4, step: 1, defaultValue: 2 });
    expect(slider("Amount")).toMatchObject({ value: 0, min: 0, max: 100, step: 1, defaultValue: 0 });
    expect(toggle()?.checked).toBe(false);
  });

  it("groups the sliders as core's panels do", () => {
    const { view } = setup();
    const groups = [...view.container.querySelectorAll("[data-slider]")].map((el) => el.parentElement);
    expect(groups[0]).toBe(groups[1]);
    expect(groups[0]?.getAttribute("data-gap")).toBe("2");
  });

  it("writes a typed value snapped to the slider's whole steps", () => {
    const { rig, slider } = setup({ [qualified("amount")]: 50 });
    act(() => slider("Amount").onChange(12.5));
    expect(rig.params()[qualified("amount")]).toBe(13);
    act(() => slider("Iterations").onChange(2.5));
    expect(rig.params()[qualified("passes")]).toBe(3);
    expect(rig.params()[qualified("draws")]).toBe(3);
  });

  it("clamps a typed value to the slider's range before writing it, as the box shows it", () => {
    const { rig, slider } = setup({ [qualified("amount")]: 50 });
    act(() => slider("Amount").onChange(250));
    expect(rig.params()[qualified("amount")]).toBe(100);
    act(() => slider("Amount").onChange(-5));
    expect(rig.params()[qualified("amount")]).toBe(0);
    act(() => slider("Amount").onChange(50));
    act(() => slider("Iterations").onChange(9));
    expect(rig.params()[qualified("passes")]).toBe(4);
    expect(rig.params()[qualified("draws")]).toBe(4);
    act(() => slider("Iterations").onChange(0));
    expect(rig.params()[qualified("passes")]).toBe(1);
    expect(rig.params()[qualified("draws")]).toBe(1);
  });

  it("writes the value and the draw count as a slider moves, and one undo step on release", () => {
    const { rig, slider } = setup();
    act(() => slider("Amount").onChange(50));
    expect(rig.params()).toEqual({ [qualified("amount")]: 50, [qualified("draws")]: 2 });
    expect(slider("Amount").value).toBe(50);
    act(() => slider("Amount").onCommit?.());
    expect(rig.commits).toEqual(["Sharpen Edges: amount"]);
  });

  it("sizes the draw count by the iterations the edit holds", () => {
    const { rig, slider } = setup({ [qualified("amount")]: 50 });
    act(() => slider("Iterations").onChange(4));
    expect(rig.params()[qualified("draws")]).toBe(4);
    act(() => slider("Iterations").onCommit?.());
    expect(rig.commits).toEqual(["Sharpen Edges: iterations"]);
  });

  it("draws nothing while the amount is 0, whatever the iterations", () => {
    const { rig, slider } = setup();
    act(() => slider("Iterations").onChange(3));
    expect(rig.params()[qualified("draws")]).toBe(0);
  });

  it("insets its rows as core's panels do in the dock, and leaves a mask card's own inset alone", () => {
    const docked = setup().view.container.firstElementChild as HTMLElement;
    expect(docked.style.padding).toBe("12px");
    cleanup();
    const inMask = setup({}, "mask-1").view.container.firstElementChild as HTMLElement;
    expect(inMask.style.padding).toBe("");
  });

  it("switches luminance only on and off in one undo step each", () => {
    const { rig, toggle } = setup({ [qualified("amount")]: 50 });
    act(() => void fireEvent.click(toggle() as HTMLInputElement));
    expect(rig.params()[qualified("luminanceOnly")]).toBe(true);
    expect(rig.params()[qualified("draws")]).toBe(2);
    expect(rig.commits).toEqual(["Sharpen Edges: luminance only"]);
    act(() => void fireEvent.click(toggle() as HTMLInputElement));
    expect(rig.params()[qualified("luminanceOnly")]).toBe(false);
  });

  it("explains Steady in a tooltip, not a line of text in the panel", () => {
    const { view, toggle } = setup();
    const tip = toggle("Steady")?.closest("[title]")?.getAttribute("title") ?? "";
    expect(tip).toMatch(/flip/);
    expect(view.container.textContent).not.toContain(tip);
  });

  // At a high amount over four iterations a few noisy pixels still move by a
  // few levels with Steady on, so the tooltip promises fewer flips, not none.
  it("doesn't promise that Steady stops every flip", () => {
    const { toggle } = setup();
    const tip = toggle("Steady")?.closest("[title]")?.getAttribute("title") ?? "";
    expect(tip).not.toMatch(/can't|cannot|won't|never/);
    expect(tip).toMatch(/fewer/);
  });

  // The tooltip's wrapper is a block holding the inline switch, which adds a
  // line box under it and shrinks the switch to its label; Luminance only's
  // spans the row. A flex column lays the switch out as the Stack does.
  it("lays Steady's switch out as Luminance only's, across the row with no extra line under it", () => {
    const { toggle } = setup();
    const wrapper = toggle("Steady")?.closest<HTMLElement>("[title]");
    expect(wrapper?.style.display).toBe("flex");
    expect(wrapper?.style.flexDirection).toBe("column");
  });

  it("switches Steady on and off in one undo step each, keeping the draw count", () => {
    const { rig, toggle } = setup({ [qualified("amount")]: 50, [qualified("steady")]: false });
    act(() => void fireEvent.click(toggle("Steady") as HTMLInputElement));
    expect(rig.params()[qualified("steady")]).toBe(true);
    expect(rig.params()[qualified("draws")]).toBe(2);
    expect(rig.commits).toEqual(["Sharpen Edges: steady"]);
    act(() => void fireEvent.click(toggle("Steady") as HTMLInputElement));
    expect(rig.params()[qualified("steady")]).toBe(false);
  });

  // The preference decides how sharpening starts; a photo keeps what it was
  // sharpened with, so one sharpened before Steady existed renders as it did.
  describe("with Steady preferred for new sharpening", () => {
    const preferred = { steadyByDefault: true };

    it("shows it on for an edit not yet sharpened, and writes it with the first change", () => {
      const { rig, slider, toggle } = setup({}, null, preferred);
      expect(toggle("Steady")?.checked).toBe(true);
      act(() => slider("Amount").onChange(40));
      expect(rig.params()[qualified("steady")]).toBe(true);
    });

    it("does the same inside a mask", () => {
      const { rig, slider, toggle } = setup({}, "mask-1", preferred);
      expect(toggle("Steady")?.checked).toBe(true);
      act(() => slider("Amount").onChange(40));
      expect(rig.params()[qualified("steady")]).toBe(true);
    });

    it("leaves an edit sharpened without it as it was", () => {
      const { rig, slider, toggle } = setup({ [qualified("amount")]: 40 }, null, preferred);
      expect(toggle("Steady")?.checked).toBe(false);
      act(() => slider("Amount").onChange(60));
      expect(rig.params()[qualified("steady")]).toBeUndefined();
    });

    it("keeps an edit's own choice", () => {
      const { toggle } = setup({ [qualified("steady")]: false }, null, preferred);
      expect(toggle("Steady")?.checked).toBe(false);
    });
  });

  it("follows the preference as it changes, for an edit not yet sharpened", () => {
    const { rig, slider, toggle } = setup({}, null, { steadyByDefault: true });
    expect(toggle("Steady")?.checked).toBe(true);
    act(() => rig.setSetting("steadyByDefault", false));
    expect(toggle("Steady")?.checked).toBe(false);
    act(() => slider("Amount").onChange(30));
    expect(rig.params()[qualified("steady")]).toBeUndefined();
    act(() => rig.setSetting("steadyByDefault", true));
    expect(toggle("Steady")?.checked).toBe(false);
  });

  it("shows Steady on once the preference turns on, and writes it with the first change", () => {
    const { rig, slider, toggle } = setup();
    act(() => rig.setSetting("steadyByDefault", true));
    expect(toggle("Steady")?.checked).toBe(true);
    act(() => slider("Amount").onChange(30));
    expect(rig.params()[qualified("steady")]).toBe(true);
  });

  it("starts new sharpening strict while the preference is off, writing nothing more than before", () => {
    const { rig, slider, toggle } = setup();
    expect(toggle("Steady")?.checked).toBe(false);
    act(() => slider("Amount").onChange(40));
    expect(rig.params()[qualified("steady")]).toBeUndefined();
  });
});
