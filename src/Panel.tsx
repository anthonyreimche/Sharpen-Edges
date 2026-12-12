// The panel: Iterations, Amount, Luminance only and Steady.
//
// It edits whatever useParamScope hands it: the photo's bag in the dock, a
// mask's in the Masking panel. A drag writes the value and the draw count
// live and commits on release, so one gesture is one undo step; each change
// reads the bag the scope holds now, as drags outrun renders.

import { DEFAULT_PARAMS, RANGES, drawCount, type Params } from "./model";
import { DRAWS_KEY, STEADY_PREFERENCE, inRange, qualified, readParams, shownSteady } from "./params";
import { React, api } from "./rt";

/** The Steady preference, kept current as Preferences change it. */
function useSteadyPreference(): boolean {
  const read = () => api.settings.get(STEADY_PREFERENCE, DEFAULT_PARAMS.steady);
  const [preferred, setPreferred] = React.useState(read);
  React.useEffect(() => {
    setPreferred(read());
    return api.settings.onChange((key) => {
      if (key === STEADY_PREFERENCE) setPreferred(read());
    });
  }, []);
  return preferred;
}

export function SharpenEdgesPanel() {
  const { Slider } = api.components;
  const { Stack, Toggle } = api.ui;
  const scope = api.develop.useParamScope();
  const preferred = useSteadyPreference();
  const params = readParams(scope.getParams());
  const steady = shownSteady(scope.getParams(), preferred);
  const t = api.i18n.useT();

  // The first change to an edit not yet sharpened also writes the Steady it shows, when that is the preference's on.
  const change = (patch: Partial<Params>) => {
    const bag = scope.getParams();
    const next = { ...readParams(bag), ...patch };
    const [key] = Object.keys(patch) as (keyof Params)[];
    const seeded = !(qualified("steady") in bag) && shownSteady(bag, preferred) ? { [qualified("steady")]: true } : {};
    scope.setParams({ ...seeded, [qualified(key)]: next[key], [qualified(DRAWS_KEY)]: drawCount(next) });
  };

  // A mask's copy sits in the mask card, which insets its body already.
  return (
    <Stack gap={6} style={scope.maskId === null ? { padding: 12 } : undefined}>
      <Stack gap={2}>
        <Slider
          label={t("Iterations")}
          value={params.passes}
          min={RANGES.passes.min}
          max={RANGES.passes.max}
          step={1}
          defaultValue={DEFAULT_PARAMS.passes}
          onChange={(passes) => change({ passes: inRange("passes", passes) })}
          onCommit={() => scope.commit("Sharpen Edges: iterations")}
        />
        <Slider
          label={t("Amount")}
          value={params.amount}
          min={RANGES.amount.min}
          max={RANGES.amount.max}
          step={1}
          defaultValue={DEFAULT_PARAMS.amount}
          onChange={(amount) => change({ amount: inRange("amount", amount) })}
          onCommit={() => scope.commit("Sharpen Edges: amount")}
        />
      </Stack>
      <Toggle
        label={t("Luminance only")}
        checked={params.luminanceOnly}
        onChange={(luminanceOnly) => {
          change({ luminanceOnly });
          scope.commit("Sharpen Edges: luminance only");
        }}
      />
      {/* Toggle takes no title before Safelight 3.2.9. The flex column keeps the
          wrapper from adding a line box and lets the switch span the row. */}
      <div
        style={{ display: "flex", flexDirection: "column" }}
        title={t(
          "Eases each edge test in instead of switching it, so a small change elsewhere in the edit flips far fewer single noisy pixels, and by less. Sharpens a little less at the same amount.",
        )}>
        <Toggle
          label={t("Steady")}
          checked={steady}
          onChange={(on) => {
            change({ steady: on });
            scope.commit("Sharpen Edges: steady");
          }}
        />
      </div>
    </Stack>
  );
}
