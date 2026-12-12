//#region src/model.ts
var e = {
	passes: 2,
	amount: 0,
	luminanceOnly: !1,
	steady: !1
}, t = {
	passes: {
		min: 1,
		max: 4
	},
	amount: {
		min: 0,
		max: 100
	}
}, n = t.passes.max, r = (e) => e.amount > 0 ? e.passes : 0, i = [
	1 / 8,
	1 / 3,
	1 / 3
], a = .001, o = [
	0,
	.1,
	.35,
	.55
], s = [
	[0, 0],
	[-1, 0],
	[1, 0],
	[-2, 0],
	[2, 0],
	[0, -1],
	[0, 1],
	[0, -2],
	[0, 2],
	[-1, -1],
	[1, 1],
	[1, -1],
	[-1, 1],
	[-2, -2],
	[2, 2],
	[2, -2],
	[-2, 2]
], c = "sharpen-edges", l = `${c}.edges`, u = [
	"passes",
	"amount",
	"luminanceOnly",
	"steady"
], d = "draws", f = (e) => `${l}.${e}`, p = (e, n) => Math.round(Math.min(Math.max(n, t[e].min), t[e].max));
function m(t) {
	let n = { ...e }, r = t[f("passes")];
	typeof r == "number" && Number.isFinite(r) && (n.passes = p("passes", r));
	let i = t[f("amount")];
	typeof i == "number" && Number.isFinite(i) && (n.amount = p("amount", i));
	let a = t[f("luminanceOnly")];
	typeof a == "boolean" && (n.luminanceOnly = a);
	let o = t[f("steady")];
	return typeof o == "boolean" && (n.steady = o), n;
}
function h(e) {
	return {
		[f("passes")]: e.passes,
		[f("amount")]: e.amount,
		[f("luminanceOnly")]: e.luminanceOnly,
		[f("steady")]: e.steady,
		[f(d)]: r(e)
	};
}
function g(e) {
	if (!u.some((t) => f(t) in e) && !(f("draws") in e)) return null;
	let t = r(m(e));
	return e[f("draws")] === t ? null : { [f(d)]: t };
}
var _ = (t = e.steady) => h({
	...e,
	steady: t
});
function v(t, n) {
	return t && u.some((e) => f(e) in t) || n[f("steady")] !== e.steady || m(n).amount !== 0 ? null : { [f("steady")]: void 0 };
}
var y = "steadyByDefault";
function b(e, t) {
	return typeof e[f("steady")] == "boolean" ? m(e).steady : m(e).amount === 0 && t;
}
//#endregion
//#region src/rt.ts
var x, S;
function C(e) {
	S = e, x = e.react;
}
//#endregion
//#region src/Panel.tsx
function w() {
	let t = () => S.settings.get(y, e.steady), [n, r] = x.useState(t);
	return x.useEffect(() => (r(t()), S.settings.onChange((e) => {
		e === "steadyByDefault" && r(t());
	})), []), n;
}
function T() {
	let { Slider: n } = S.components, { Stack: i, Toggle: a } = S.ui, o = S.develop.useParamScope(), s = w(), c = m(o.getParams()), l = b(o.getParams(), s), u = S.i18n.useT(), h = (e) => {
		let t = o.getParams(), n = {
			...m(t),
			...e
		}, [i] = Object.keys(e), a = !(f("steady") in t) && b(t, s) ? { [f("steady")]: !0 } : {};
		o.setParams({
			...a,
			[f(i)]: n[i],
			[f(d)]: r(n)
		});
	};
	return /* @__PURE__ */ x.createElement(i, {
		gap: 6,
		style: o.maskId === null ? { padding: 12 } : void 0
	}, /* @__PURE__ */ x.createElement(i, { gap: 2 }, /* @__PURE__ */ x.createElement(n, {
		label: u("Iterations"),
		value: c.passes,
		min: t.passes.min,
		max: t.passes.max,
		step: 1,
		defaultValue: e.passes,
		onChange: (e) => h({ passes: p("passes", e) }),
		onCommit: () => o.commit("Sharpen Edges: iterations")
	}), /* @__PURE__ */ x.createElement(n, {
		label: u("Amount"),
		value: c.amount,
		min: t.amount.min,
		max: t.amount.max,
		step: 1,
		defaultValue: e.amount,
		onChange: (e) => h({ amount: p("amount", e) }),
		onCommit: () => o.commit("Sharpen Edges: amount")
	})), /* @__PURE__ */ x.createElement(a, {
		label: u("Luminance only"),
		checked: c.luminanceOnly,
		onChange: (e) => {
			h({ luminanceOnly: e }), o.commit("Sharpen Edges: luminance only");
		}
	}), /* @__PURE__ */ x.createElement("div", {
		style: {
			display: "flex",
			flexDirection: "column"
		},
		title: u("Eases each edge test in instead of switching it, so a small change elsewhere in the edit flips far fewer single noisy pixels, and by less. Sharpens a little less at the same amount.")
	}, /* @__PURE__ */ x.createElement(a, {
		label: u("Steady"),
		checked: l,
		onChange: (e) => {
			h({ steady: e }), o.commit("Sharpen Edges: steady");
		}
	})));
}
//#endregion
//#region src/glsl.ts
function E(e) {
	let t = e.toPrecision(10);
	if (/e/i.test(t)) {
		let [e, n] = t.split(/e/i);
		return `${e.includes(".") ? e : `${e}.0`}e${Number(n)}`;
	}
	return t.includes(".") ? t.replace(/0+$/, "").replace(/\.$/, ".0") : `${t}.0`;
}
var D = E;
s.length + 1;
var O = [
	"v",
	"W1",
	"E1",
	"W2",
	"E2",
	"N1",
	"S1",
	"N2",
	"S2",
	"NW",
	"SE",
	"NE",
	"SW",
	"NW2",
	"SE2",
	"NE2",
	"SW2"
], k = (e) => s.map((t, n) => `t${n}.${e}`).join(", "), A = `
// Color::XYZ2Lab on the sRGB working matrix: RGB to (L*, a*, b*).
vec3 seLab(vec3 rgb) {
  const mat3 toXyz = mat3(0.4360747, 0.2225045, 0.0139322, 0.3850649, 0.7168786, 0.0971045, 0.1430804, 0.0606169, 0.7141733);
  const float eps = ${D(216 / 24389)};
  const float kappa = ${D(24389 / 27)};
  vec3 xyz = toXyz * rgb;
  vec3 t = vec3(xyz.x / 0.9642, xyz.y, xyz.z / 0.8249);
  vec3 f = vec3(
    t.x > eps ? pow(t.x, 1.0 / 3.0) : (kappa * t.x + 16.0) / 116.0,
    t.y > eps ? pow(t.y, 1.0 / 3.0) : (kappa * t.y + 16.0) / 116.0,
    t.z > eps ? pow(t.z, 1.0 / 3.0) : (kappa * t.z + 16.0) / 116.0);
  float L = t.y > eps ? 116.0 * f.y - 16.0 : kappa * t.y;
  return vec3(L, 500.0 * (f.x - f.y), 200.0 * (f.y - f.z));
}
// Color::Lab2XYZ, then the inverse working matrix: (L*, a*, b*) to RGB.
vec3 seRgb(vec3 lab) {
  const mat3 fromXyz = mat3(3.1338561, -0.9787684, 0.0719453, -1.6168667, 1.9161415, -0.2289914, -0.4906146, 0.0334540, 1.4052427);
  const float kappa = ${D(24389 / 27)};
  float fy = (lab.x + 16.0) / 116.0;
  float fx = 0.002 * lab.y + fy;
  float fz = fy - 0.005 * lab.z;
  float x = (fx > ${D(6 / 29)} ? fx * fx * fx : (116.0 * fx - 16.0) / kappa) * 0.9642;
  float z = (fz > ${D(6 / 29)} ? fz * fz * fz : (116.0 * fz - 16.0) / kappa) * 0.8249;
  float y = lab.x > 8.0 ? fy * fy * fy : lab.x / kappa;
  return fromXyz * vec3(x, y, z);
}
`, j = `${A}
// What a half-float store should do to a value, whichever back end stores it:
// round to the nearest half (a value that already is one stores exactly).
float seUlp(float v) {
  highp int e = ((floatBitsToInt(v) >> 23) & 255) - 127;
  return intBitsToFloat((max(e - 10, -24) + 127) << 23);
}
float seHalfRound(float v) {
  float x = clamp(v, -65504.0, 65504.0);
  float q = seUlp(x);
  return roundEven(x / q) * q;
}
vec3 seHalf(vec3 v) { return vec3(seHalfRound(v.x), seHalfRound(v.y), seHalfRound(v.z)); }
vec4 seHalf4(vec4 v) { return vec4(seHalf(v.xyz), seHalfRound(v.w)); }
// The carried state (L* hi, L* lo, a*, b*) / 100 as (L*, a*, b*) / 100, exact:
// a half plus a remainder below its rounding step needs fewer bits than a float.
vec3 seCarried(vec4 s) {
  return vec3(s.x + s.y, s.z, s.w);
}
// (L*, a*, b*) / 100 as a draw stores it and the next reads it back.
vec3 seCarry(vec3 s) {
  float hi = seHalfRound(s.x);
  return vec3(hi + seHalfRound(s.x - hi), seHalfRound(s.y), seHalfRound(s.z));
}
// The carried state as (L*, a*, b*).
vec3 seState(vec4 s) {
  return seCarried(s) * ${D(100)};
}
// A texel in L*, a*, b*: converted from RGB on the first draw, else the carried state.
vec3 seTap(ivec2 t) {
  vec4 s = fetchPrev4(t);
  return uPassIndex == 0 ? seLab(s.rgb) : seState(s);
}
float seSqr(float v) { return v * v; }
float seIntp(float a, float b, float c) { return a * (b - c) + c; }
// Steady's weight for one side s of a direction (s2 one further out): the
// strict weight's factors, each difference held off 0 by the floor, at half
// its power. The strict weight is 0 wherever two of the values it compares
// match, which noise does all the time; there it swings the estimate to the
// far side, and a change far under a level elsewhere moves it back.
float seSoft(float x) { return sqrt(x * x + ${D(1)}); }
float seSteadyWeight(float v, float s, float s2, float p1, float p2, float q1, float q2) {
  return sqrt(seSoft(s2 - s)) * seSoft(s - v) * seSoft(s - p1) * seSoft(s - p2) * sqrt(sqrt(seSoft(s - q1) * seSoft(s - q2)));
}
// One direction's estimate: the two sides' neighbours a and b (a2, b2 one
// further out), the pair p across the line and the pair q across it two out.
// Eased (Steady), the sides take seSteadyWeight, and the pull fades back to v
// toward either end of the interval, where the strict test cuts it off
// whatever its size.
float seCandidate(float v, float contrast, float a, float a2, float b, float b2, float p1, float p2, float q1, float q2, bool eased) {
  if (!(v < max(a, b) && v > min(a, b))) return v;
  if (eased) {
    float wA = seSteadyWeight(v, a, a2, p1, p2, q1, q2);
    float wB = seSteadyWeight(v, b, b2, p1, p2, q1, q2);
    float estimate = seIntp(contrast, (a * wB + b * wA) / (wA + wB), v);
    float u = min(abs(v - a), abs(v - b)) / abs(a - b);
    return seIntp(smoothstep(0.0, 0.5, u), estimate, v);
  }
  float f1 = abs(a2 - a);
  float f2 = a - v;
  float f3 = (a - p1) * (a - p2);
  float f4 = sqrt(abs((a - q1) * (a - q2)));
  float difA = f1 * seSqr(f2 * f3) * f4;
  if (!(difA > 0.0)) return v;
  f1 = abs(b2 - b);
  f2 = b - v;
  f3 = (b - p1) * (b - p2);
  f4 = sqrt(abs((b - q1) * (b - q2)));
  float difB = f1 * seSqr(f2 * f3) * f4;
  if (!(difB > 0.0)) return v;
  if (!(difA + difB > 0.0)) return v;
  return seIntp(contrast, (a * difB + b * difA) / (difA + difB), v);
}
// MLsharpen's inner loop for one channel: its 17 values (the order of TAPS),
// the channel's contrast gain, the strength (the amount as a fraction) and a
// third of it, and whether the strict tests are eased (Steady).
float seEdge(${O.map((e) => `float ${e}`).join(", ")}, float gain, float strength, float strengthBy3, bool eased) {
  float wH = ${D(a)} + abs(E1 - W1);
  float wV = ${D(a)} + abs(S1 - N1);
  float s = 2.0 / (2.0 + abs(wH - wV));
  // Eased, both diagonal differences are lifted before their ratio: near 0,
  // as on two flat diagonals, the bare ratio swings by orders of magnitude.
  float lift = eased ? ${D(1)} : 0.0;
  float wD1 = ${D(a)} + abs(SE - NW) * s + lift;
  float wD2 = ${D(a)} + abs(SW - NE) * s + lift;
  s = wD1;
  wD1 /= wD2;
  wD2 /= s;
  float contrast = min(sqrt(seSqr(E1 - W1) + seSqr(S1 - N1)) * gain, 1.0);
  float lumH = seCandidate(v, contrast, W1, W2, E1, E2, N1, S1, N2, S2, eased);
  float lumV = seCandidate(v, contrast, N1, N2, S1, S2, W1, E1, W2, E2, eased);
  float lumD1 = seCandidate(v, contrast, NW, NW2, SE, SE2, NE, SW, NE2, SW2, eased);
  float lumD2 = seCandidate(v, contrast, SW, SW2, NE, NE2, NW, SE, NW2, SE2, eased);
  // Not to sharpen diagonals too much: a third of the strength where one axis is much flatter.
  // Eased, that third ramps in and out across the same ratios.
  float lo = min(wH, wV);
  float hi = max(wH, wV);
  float weight = lo > 0.05 * hi ? (lo < 0.45 * hi ? strengthBy3 : strength) : strength;
  if (eased) {
    float ratio = lo / hi;
    weight = strength - (strength - strengthBy3) * smoothstep(${D(o[0])}, ${D(o[1])}, ratio) * (1.0 - smoothstep(${D(o[2])}, ${D(o[3])}, ratio));
  }
  return seIntp(weight, (lumH * wH + lumV * wV + lumD1 * wD1 + lumD2 * wD2) / (wH + wV + wD1 + wD2), v);
}
`, M = `
ivec2 size = ivec2(floor(1.0 / uTexel + 0.5));
ivec2 px = ivec2(gl_FragCoord.xy);
bool firstDraw = uPassIndex == 0;
vec3 own = firstDraw ? seLab(c.rgb) : seState(c);
vec3 held = firstDraw ? own / ${D(100)} : seCarried(c);
vec3 result = own;
if (px.x >= 2 && px.y >= 2 && px.x < size.x - 2 && px.y < size.y - 2) {
  ${s.map(([e, t], n) => `vec3 t${n} = seTap(px + ivec2(${e}, ${t}));`).join("\n  ")}
  float pct = clamp(amount, ${D(t.amount.min)}, ${D(t.amount.max)});
  float am = pct / 100.0;
  float am3 = pct / 300.0;
  float l = seEdge(${k("x")}, ${D(i[0])}, am, am3, steady);
  // l as it is, where the tool takes its absolute value: unclipped, a deep blue
  // outside the gamut has an L* below 0, which that would flip at any amount. The estimate blends the
  // pixel with its neighbours, so it only goes below 0 where they do. Steady fades the change out
  // over the last 2 L* below the limit rather than cutting it off there.
  if (own.x < ${D(92)}) result.x = steady ? seIntp(smoothstep(${D(90)}, ${D(92)}, own.x), own.x, l) : l;
  if (!luminanceOnly) {
    result.y = seEdge(${k("y")}, ${D(i[1])}, am, am3, steady);
    result.z = seEdge(${k("z")}, ${D(i[2])}, am, am3, steady);
  }
}
vec3 state = held + (result - own) / ${D(100)};
if (uPassIndex == uPassCount - 1) {
  vec3 start = firstDraw ? held : seCarry(seLab(fetchInput(px)) / ${D(100)});
  c = vec4(held - start + (result - own) / ${D(100)}, 0.0);
} else {
  float hi = seHalfRound(state.x);
  c = vec4(hi, state.x - hi, state.y, state.z);
}
c = seHalf4(c);
`, N = `
if (draws > 0) {
  vec3 lab = seLab(c);
  c += seRgb(lab + stageResult * ${D(100)}) - seRgb(lab);
}
`, P = [
	"amount",
	"luminanceOnly",
	"steady"
], F = ["passes"], I = {
	passes: {
		key: "passes",
		glslType: "int",
		default: e.passes,
		range: {
			...t.passes,
			step: 1
		},
		label: "Iterations"
	},
	amount: {
		key: "amount",
		glslType: "float",
		default: e.amount,
		range: {
			...t.amount,
			step: 1
		},
		label: "Amount"
	},
	luminanceOnly: {
		key: "luminanceOnly",
		glslType: "bool",
		default: e.luminanceOnly,
		label: "Luminance only"
	},
	steady: {
		key: "steady",
		glslType: "bool",
		default: e.steady,
		label: "Steady"
	}
}, L = {
	key: d,
	glslType: "int",
	default: 0,
	computed: !0
};
function R() {
	return {
		id: l,
		name: "Sharpen Edges",
		phase: "display-adjust",
		priority: 120,
		reads: "current",
		space: {
			encoding: "linear",
			primaries: "rec709"
		},
		glsl: N,
		helpers: A,
		uniforms: [
			...F.map((e) => I[e]),
			...P.map((e) => I[e]),
			L
		],
		passes: [{
			channels: 4,
			glsl: M,
			helpers: j,
			iterations: {
				key: d,
				max: n
			},
			uniforms: P.map((e) => I[e])
		}],
		computeUniforms: ({ paramBag: e }) => ({ [d]: r(m(e)) }),
		dormantWhen: { amount: 0 },
		mask: { maskable: !0 }
	};
}
//#endregion
//#region src/index.tsx
var z = `${c}.panel`, B = null;
function V() {
	let t = S.stores.useDevelopStore.getState();
	t.setDynParams(_(S.settings.get(y, e.steady))), t.commitEdit("Sharpen Edges reset", { detail: "All settings" });
}
function H(t) {
	C(t), t.registerProcessingStage(R()), t.registerSettings({
		title: "Sharpen Edges",
		keywords: [
			"sharpen",
			"steady",
			"flicker",
			"noise"
		],
		fields: [{
			key: y,
			label: "Start new sharpening with Steady on",
			hint: "Steady eases each edge test in, so a small change elsewhere in the edit flips far fewer single noisy pixels, and by less; it sharpens a little less at the same amount. Photos already sharpened keep their own setting.",
			type: "boolean",
			default: e.steady
		}]
	}), t.registerPanel({
		id: z,
		title: "Sharpen Edges",
		component: T,
		defaultDock: {
			module: "develop",
			direction: "right",
			width: 280
		},
		modules: ["develop"],
		onReset: V,
		mask: {
			component: T,
			owns: [...u.map(f), f(d)]
		}
	}), B?.(), B = t.stores.useDevelopStore.subscribe((e, t) => {
		if (e.params.masks !== t.params.masks) for (let n of e.params.masks) {
			let r = t.params.masks.find((e) => e.id === n.id);
			if (r && r.bag === n.bag) continue;
			let i = n.bag ? v(r?.bag, n.bag) : null;
			if (i) {
				e.updateMaskBag(n.id, i);
				continue;
			}
			let a = n.bag ? g(n.bag) : null;
			a && e.updateMaskBag(n.id, a);
		}
		if (e.paramBag === t.paramBag) return;
		let n = g(e.paramBag);
		n && e.setDynParams(n);
	});
}
function U() {
	B?.(), B = null;
}
//#endregion
export { z as PANEL_ID, H as activate, U as deactivate };

//# sourceMappingURL=index.js.map