// Generated from the diamond-maker project by build-diamond-maker.mjs. Don't
// edit this file.
//
// It declares pccDiamondMaker, an object with the functions that
// chat-background.js uses.
const pccDiamondMaker = ((exports) => {
Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
let node_util = require("node:util");
// node_modules/ayy/index.js
/**
* Format `value` for an assertion error message with `util.inspect`, or in runtimes without it,
* node-inspect-extracted's copy, which can't see e.g. a settled Promise's value.
* @returns the formatted value, or if formatting it threw (e.g. for a revoked Proxy outside Node,
*          or a custom inspect function with a bug), "<uninspectable value: ...>" with what was
*          thrown, so that the assertion still fails with its own error
*/
function inspect(value) {
	try {
		return (0, node_util.inspect)(value);
	} catch (error) {
		return `<uninspectable value: ${error instanceof Error ? `${error.name}: ${error.message}` : typeof error}>`;
	}
}
var AssertionError = class extends Error {
	/**
	* @param message the whole error message
	* @param stackStartFn the function whose caller should be at the top of the stack;
	*        in engines without `Error.captureStackTrace`, the stack starts inside ayy instead
	*/
	constructor(message, stackStartFn) {
		super(message);
		delete this.message;
		this.name = "AssertionError";
		this.message = message;
		Error.captureStackTrace?.(this, stackStartFn);
	}
};
function _appendExtraMessage(message, extraMessageOrFn) {
	let out = message;
	if (typeof extraMessageOrFn === "function") out += `: ${extraMessageOrFn()}`;
	else if (extraMessageOrFn !== void 0) out += `: ${extraMessageOrFn}`;
	return out;
}
/**
* Assert that `value` is truthy and throw `AssertionError` if it is not.
* @param value value to test
* @param extraMessageOrFn string to append to the assertion error, or a 0-arg callable that returns such a string
*/
function base_A(value, extraMessageOrFn) {
	if (!value) throw new AssertionError(_appendExtraMessage(`A(...): ${inspect(value)} not truthy`, extraMessageOrFn), A);
}
/**
* Assert that `a` is the same value as `b` (using `Object.is`) and throw `AssertionError` if it is not.
* @param a first value
* @param b second value
* @param extraMessageOrFn string to append to the assertion error, or a 0-arg callable that returns such a string
*/
function is(a, b, extraMessageOrFn) {
	if (!Object.is(a, b)) throw new AssertionError(_appendExtraMessage(`A.is(...): !Object.is(${inspect(a)}, ${inspect(b)})`, extraMessageOrFn), A.is);
}
/**
* Assert that `a` is not the same value as `b` (using `Object.is`) and throw `AssertionError` if it is.
* @param a first value
* @param b second value
* @param extraMessageOrFn string to append to the assertion error, or a 0-arg callable that returns such a string
*/
function nis(a, b, extraMessageOrFn) {
	if (Object.is(a, b)) throw new AssertionError(_appendExtraMessage(`A.nis(...): Object.is(${inspect(a)}, ${inspect(b)})`, extraMessageOrFn), A.nis);
}
/**
* Assert that `a` is equal to `b` (`===`) and throw `AssertionError` if it is not.
* @param a first value
* @param b second value
* @param extraMessageOrFn string to append to the assertion error, or a 0-arg callable that returns such a string
*/
function eq(a, b, extraMessageOrFn) {
	if (a !== b) throw new AssertionError(_appendExtraMessage(`A.eq(...): ${inspect(a)} !== ${inspect(b)}`, extraMessageOrFn), A.eq);
}
/**
* Assert that `a` is not equal to `b` (`!==`) and throw `AssertionError` if it is.
* @param a first value
* @param b second value
* @param extraMessageOrFn string to append to the assertion error, or a 0-arg callable that returns such a string
*/
function neq(a, b, extraMessageOrFn) {
	if (a === b) throw new AssertionError(_appendExtraMessage(`A.neq(...): ${inspect(a)} === ${inspect(b)}`, extraMessageOrFn), A.neq);
}
/**
* Assert that `a` is less than `b` (`<`) and throw `AssertionError` if it is not.
* @param a first value
* @param b second value
* @param extraMessageOrFn string to append to the assertion error, or a 0-arg callable that returns such a string
*/
function lt(a, b, extraMessageOrFn) {
	if (!(a < b)) throw new AssertionError(_appendExtraMessage(`A.lt(...): !(${inspect(a)} < ${inspect(b)})`, extraMessageOrFn), A.lt);
}
/**
* Assert that `a` is less than or equal to `b` (`<=`) and throw `AssertionError` if it is not.
* @param a first value
* @param b second value
* @param extraMessageOrFn string to append to the assertion error, or a 0-arg callable that returns such a string
*/
function lte(a, b, extraMessageOrFn) {
	if (!(a <= b)) throw new AssertionError(_appendExtraMessage(`A.lte(...): !(${inspect(a)} <= ${inspect(b)})`, extraMessageOrFn), A.lte);
}
/**
* Assert that `a` is greater than `b` (`>`) and throw `AssertionError` if it is not.
* @param a first value
* @param b second value
* @param extraMessageOrFn string to append to the assertion error, or a 0-arg callable that returns such a string
*/
function gt(a, b, extraMessageOrFn) {
	if (!(a > b)) throw new AssertionError(_appendExtraMessage(`A.gt(...): !(${inspect(a)} > ${inspect(b)})`, extraMessageOrFn), A.gt);
}
/**
* Assert that `a` is greater than or equal to `b` (`>=`) and throw `AssertionError` if it is not.
* @param a first value
* @param b second value
* @param extraMessageOrFn string to append to the assertion error, or a 0-arg callable that returns such a string
*/
function gte(a, b, extraMessageOrFn) {
	if (!(a >= b)) throw new AssertionError(_appendExtraMessage(`A.gte(...): !(${inspect(a)} >= ${inspect(b)})`, extraMessageOrFn), A.gte);
}
var A = Object.assign(base_A, {
	is,
	nis,
	eq,
	neq,
	lt,
	lte,
	gt,
	gte
});
// ../../websites/diamond-maker/src/lib/oklch.ts
/** Gamma-encodes one linear sRGB channel (the sRGB transfer function). */
function encode_channel(linear) {
	if (linear <= .0031308) return 12.92 * linear;
	return 1.055 * linear ** (1 / 2.4) - .055;
}
/** Linearizes one gamma-encoded sRGB channel. */
function decode_channel(encoded) {
	if (encoded <= .04045) return encoded / 12.92;
	return ((encoded + .055) / 1.055) ** 2.4;
}
/** OKLCH to linear sRGB, without clipping: out-of-gamut colors come back with channels outside 0..1. */
function to_linear_rgb({ l, c, h }) {
	const a = c * Math.cos(h * Math.PI / 180);
	const b = c * Math.sin(h * Math.PI / 180);
	const long = (l + .3963377774 * a + .2158037573 * b) ** 3;
	const medium = (l - .1055613458 * a - .0638541728 * b) ** 3;
	const short = (l - .0894841775 * a - 1.291485548 * b) ** 3;
	return [
		4.0767416621 * long - 3.3077115913 * medium + .2309699292 * short,
		-1.2684380046 * long + 2.6097574011 * medium - .3413193965 * short,
		-.0041960863 * long - .7034186147 * medium + 1.707614701 * short
	];
}
/** Linear sRGB to OKLCH. A gray gets hue 0 rather than whatever rounding noise suggests. */
function from_linear_rgb([r, g, b]) {
	const long = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b);
	const medium = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b);
	const short = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
	const l = .2104542553 * long + .793617785 * medium - .0040720468 * short;
	const a = 1.9779984951 * long - 2.428592205 * medium + .4505937099 * short;
	const bb = .0259040371 * long + .7827717662 * medium - .808675766 * short;
	const c = Math.hypot(a, bb);
	if (c < 1e-6) return {
		l,
		c: 0,
		h: 0
	};
	const h = Math.atan2(bb, a) * 180 / Math.PI;
	return {
		l,
		c,
		h: h < 0 ? h + 360 : h
	};
}
/** Whether the color can be shown in sRGB. */
function in_gamut(color) {
	return to_linear_rgb(color).every((channel) => channel >= -1e-6 && channel <= 1.000001);
}
/**
* The nearest color sRGB can show, found by lowering chroma with lightness and hue held, as
* CSS Color 4 recommends. Lightness outside 0..1 becomes black or white.
* @returns The color itself when it is already in gamut.
*/
function to_gamut(color) {
	if (in_gamut(color)) return color;
	if (color.l <= 0 || color.l >= 1) return {
		l: Math.min(1, Math.max(0, color.l)),
		c: 0,
		h: color.h
	};
	let low = 0;
	let high = color.c;
	for (let i = 0; i < 24; i++) {
		const mid = (low + high) / 2;
		if (in_gamut({
			...color,
			c: mid
		})) low = mid;
		else high = mid;
	}
	return {
		...color,
		c: low
	};
}
/** The color as `#rrggbb`, brought into gamut first. */
function to_hex(color) {
	return `#${to_linear_rgb(to_gamut(color)).map((linear) => {
		return Math.round(encode_channel(Math.min(1, Math.max(0, linear))) * 255).toString(16).padStart(2, "0");
	}).join("")}`;
}
/** Whether `text` is a `#rrggbb` color. */
function is_hex(text) {
	return /^#[0-9a-f]{6}$/i.test(text);
}
/**
* Reads a `#rrggbb` color.
* @param hex Six hex digits after a `#`, in either case.
*/
function from_hex(hex) {
	A(is_hex(hex), `not a #rrggbb color: ${hex}`);
	return from_linear_rgb([
		1,
		3,
		5
	].map((at) => decode_channel(parseInt(hex.slice(at, at + 2), 16) / 255)));
}
/**
* How different two colors look, as the distance between them in OKLab. About 0.02 is just
* noticeable side by side; black and white are 1 apart.
*/
function color_difference(a, b) {
	const theta = (a.h - b.h) * Math.PI / 180;
	const across = a.c ** 2 + b.c ** 2 - 2 * a.c * b.c * Math.cos(theta);
	return Math.sqrt((a.l - b.l) ** 2 + Math.max(0, across));
}
// ../../websites/diamond-maker/src/lib/num.ts
/** `n` modulo `m`, in [0, m) even for negative `n`. */
function mod(n, m) {
	return (n % m + m) % m;
}
/** The smallest positive whole number that both `n` and `m` divide; they must be positive whole numbers too. */
function least_common_multiple(n, m) {
	A.gt(n, 0);
	A.gt(m, 0);
	let [greatest_common_divisor, rest] = [n, m];
	while (rest !== 0) [greatest_common_divisor, rest] = [rest, greatest_common_divisor % rest];
	return n / greatest_common_divisor * m;
}
/**
* `n` rounded to the nearest multiple of `step`: a computed value should read back as one the
* controls could have made.
* @param step A whole number or a short decimal such as 0.25 or 0.005.
*/
function stepped(n, step) {
	const decimals = String(step).split(".")[1]?.length ?? 0;
	const rounded = Number((Math.round(n / step) * step).toFixed(decimals));
	return rounded === 0 ? 0 : rounded;
}
// ../../websites/diamond-maker/src/lib/ramp.ts
/** Chroma below which a color is gray to the eye, its hue only what it happened to be parsed as. */
var GRAY_CHROMA = .01;
/** The shortest signed way around the hue circle from `from` to `to`, in [-180, 180). */
function hue_between(from, to) {
	return mod(to - from + 180, 360) - 180;
}
/** `a` at `u` = 0 and `b` at `u` = 1, exactly, and a straight line between. */
function lerp(a, b, u) {
	return a * (1 - u) + b * u;
}
/** Whether the ramp is one color throughout, so a gradient of it has nothing to show. */
function is_flat(ramp) {
	return ramp.stops.length === 1 && ramp.sweep === 0;
}
/**
* Whether the ramp ends where it began: a lone stop swept whole turns. Such a ramp is a circle,
* and a gradient of it is spaced so as not to land on the first color twice.
*/
function closes(ramp) {
	return ramp.stops.length === 1 && ramp.sweep !== 0 && mod(ramp.sweep, 360) === 0;
}
/**
* The color a fraction of the way along the ramp, not yet brought into gamut.
* @param t 0 at the first stop, 1 at the last.
*/
function ramp_color({ stops, sweep }, t) {
	A(stops.length >= 1, "a ramp needs a stop");
	A(t >= 0 && t <= 1, `ramp fraction out of range: ${t}`);
	const legs = stops.length - 1;
	if (legs === 0) {
		const only = stops[0];
		return {
			l: only.l,
			c: only.c,
			h: mod(only.h + sweep * t, 360)
		};
	}
	const leg = Math.min(legs - 1, Math.floor(t * legs));
	const u = t * legs - leg;
	const from = stops[leg];
	const to = stops[leg + 1];
	const from_h = from.c < GRAY_CHROMA ? to.h : from.h;
	const to_h = to.c < GRAY_CHROMA ? from_h : to.h;
	const share = sweep / legs;
	const travel = hue_between(from_h, to_h) + share;
	return {
		l: lerp(from.l, to.l, u),
		c: lerp(from.c, to.c, u),
		h: mod(from_h + leg * share + travel * u, 360)
	};
}
/**
* A painter's other shade of `color`: the hue leans warm toward the light and cool toward the
* dark, and the light end has a little less chroma, since sRGB has less of it to give there.
* @param by How much lighter the shade is to be, in OKLCH lightness; negative for darker.
*/
function shaded(color, by) {
	const lighter = by > 0;
	const l = Math.min(.97, Math.max(.15, color.l + by));
	const toward = lighter ? 95 : 265;
	const lean = Math.sign(hue_between(color.h, toward)) * 20 * Math.min(1, Math.abs(by) / .35);
	const h = color.c < GRAY_CHROMA ? color.h : mod(Math.round(color.h + lean), 360);
	return {
		l: stepped(l, .005),
		c: stepped(lighter ? color.c * .85 : color.c, .001),
		h
	};
}
/**
* The ramp redrawn with `count` stops, evenly spaced along it, the sweep worked into their hues.
* The last stop is the ramp's end, unless the ramp closes: its end is its first color again.
*/
function resampled(ramp, count) {
	A.gte(count, 2);
	const legs = closes(ramp) ? count : count - 1;
	return {
		stops: Array.from({ length: count }, (_, i) => ramp_color(ramp, i / legs)),
		sweep: 0
	};
}
// ../../websites/diamond-maker/src/lib/pattern.ts
var LAYOUTS = [
	"horizontal",
	"vertical",
	"diagonal_down",
	"diagonal_up",
	"rings",
	"squares",
	"zigzag",
	"hooks",
	"cells",
	"weave",
	"scatter"
];
var REPEATS = ["cycle", "bounce"];
/**
* The smallest whole px of line width at which neighboring hairlines meet and hide the diamonds.
* Their perpendicular spacing, for lines at 45 degrees a diamond's width apart along either
* axis, is that width over the square root of two.
*/
function widest_line_width(size) {
	return Math.ceil(size / Math.SQRT2);
}
var SIZE = {
	min: 4,
	max: 1024
};
/** Bounds on the numeric fields, for the controls and for reading a pattern back from a URL or storage. */
var LIMITS = {
	size: SIZE,
	line_width: {
		min: 0,
		max: widest_line_width(SIZE.max)
	},
	line_opacity: {
		min: 0,
		max: 1
	},
	l: {
		min: 0,
		max: 1
	},
	c: {
		min: 0,
		max: .4
	},
	h: {
		min: 0,
		max: 360
	},
	stops: {
		min: 1,
		max: 5
	},
	sweep: {
		min: -360,
		max: 360
	},
	width: {
		min: 1,
		max: 64
	},
	offset: {
		min: -999,
		max: 999
	},
	checker: {
		min: -.5,
		max: .5
	},
	strapwork: {
		min: 0,
		max: 511
	}
};
/** The gray ground of the site this tool grew out of, with its 5% black hairlines. */
var DEFAULT_PATTERN = {
	size: 42,
	line_width: 1,
	line_color: "#000000",
	line_opacity: .05,
	stops: [{
		l: .76,
		c: .003,
		h: 17
	}],
	sweep: 0,
	width: 8,
	layout: "horizontal",
	repeat: "cycle",
	reverse: false,
	offset: 0,
	checker: 0,
	strapwork: 0
};
/** Throws unless every field is within its bounds and of the right shape. */
function check_pattern(p) {
	A(Number.isInteger(p.size) && p.size >= LIMITS.size.min && p.size <= LIMITS.size.max, `size out of bounds: ${p.size}`);
	A(Number.isInteger(p.width) && p.width >= LIMITS.width.min && p.width <= LIMITS.width.max, `width out of bounds: ${p.width}`);
	A(Number.isInteger(p.offset), `offset not an integer: ${p.offset}`);
	A(Number.isInteger(p.strapwork), `strapwork is not an integer: ${p.strapwork}`);
	A.gte(p.strapwork, LIMITS.strapwork.min);
	A.lte(p.strapwork, LIMITS.strapwork.max);
	A(p.stops.length >= LIMITS.stops.min && p.stops.length <= LIMITS.stops.max, `${p.stops.length} stops`);
	A(p.sweep >= LIMITS.sweep.min && p.sweep <= LIMITS.sweep.max, `sweep out of bounds: ${p.sweep}`);
}
/** How many diamonds along the ramp's way before its colors repeat. */
function period(p) {
	if (is_flat(p) || p.width <= 1) return 1;
	return p.repeat === "cycle" ? p.width : 2 * p.width - 2;
}
/**
* How many steps the folded layouts (the rings, the squares and the zigzags) go before they turn
* around: to the ramp's last color when it turns back there, and once around to the first when
* it starts over, so that a ramp that closes on itself has no edge at the fold.
*/
function fold_length(p) {
	return p.repeat === "cycle" ? p.width : Math.max(1, p.width - 1);
}
/** A triangle wave: the distance from `x` to the nearest multiple of `2 * n`, so 0 up to n and back. Keeps x's parity. */
function fold(x, n) {
	const r = mod(x, 2 * n);
	return Math.min(r, 2 * n - r);
}
/**
* Which of the hooked zigzags the diamond centered at (k, j) half-sizes belongs to, counted down
* the page. Each is two diamonds deep, and trades a diamond with its neighbors at every turn: at
* the bottom of a valley, its upper diamond goes to the zigzag above, and at a peak, its lower
* one goes to the zigzag below.
* @param slope How many diamonds a zigzag goes up or down before it turns; at least 2, or the traded diamonds meet.
*/
function hooked_zigzag(k, j, slope) {
	const row = (j + fold(k, slope)) / 2;
	const band = Math.floor(row / 2);
	const upper = mod(row, 2) === 0;
	const along = mod(k, 2 * slope);
	if (along === 0 && upper) return band - 1;
	if (along === slope && !upper) return band + 1;
	return band;
}
/**
* How many diamonds a cell has along each of its sides; odd, so that it has a middle. A cell shows
* about a third of a short ramp, so that it stands out from its neighbors and the ramp still runs
* on from cell to cell. With a long ramp it stops growing, at 9 diamonds, and shows less of it.
*/
function cell_side(p) {
	return 2 * Math.min(4, Math.max(1, Math.round(p.width / 3))) + 1;
}
/** The side of the square that the scattered layout repeats in, in diamonds. */
var SCATTER_SIDE = 12;
/**
* A 32-bit hash of three integers, in which neighboring inputs have nothing in common.
* @returns An unsigned integer.
*/
function hash(a, b, c) {
	let n = Math.imul(a, 0x9e3779b1) ^ Math.imul(b, 0x85ebca77) ^ Math.imul(c, 0xc2b2ae3d);
	n = Math.imul(n ^ n >>> 15, 739982445);
	n = Math.imul(n ^ n >>> 12, 695872825);
	return (n ^ n >>> 15) >>> 0;
}
/** How many steps along the ramp's way the diamond centered at (k, j) half-sizes is. An integer. */
function layout_position(p, k, j) {
	const n = fold_length(p);
	switch (p.layout) {
		case "horizontal": return k;
		case "vertical": return j;
		case "diagonal_down": return (k + j) / 2;
		case "diagonal_up": return (k - j) / 2;
		case "rings": return (fold(k, n) + fold(j, n)) / 2;
		case "squares": return Math.max(fold(k, n), fold(j, n));
		case "zigzag": return (j + fold(k, n)) / 2;
		case "hooks": return hooked_zigzag(k, j, n + 1);
		case "cells": {
			const side = cell_side(p);
			const a = (k + j) / 2;
			const b = (k - j) / 2;
			const u = Math.round(a / side);
			const v = Math.round(b / side);
			return Math.max(Math.abs(a - u * side), Math.abs(b - v * side)) + u + v;
		}
		case "weave": {
			const side = period(p);
			const a = (k + j) / 2;
			const b = (k - j) / 2;
			return mod(Math.floor(a / side) + Math.floor(b / side), 2) === 0 ? a : b;
		}
		case "scatter": return hash(mod(k, 24), mod(j, 24), p.width) % period(p);
	}
}
/**
* How far along the ramp its step `index` is. A ramp that closes on itself is a circle with the
* steps spaced evenly around it, so the last stops one step short of the first; any other ramp
* reaches its last color at its last step. A single step is the ramp's start.
*/
function ramp_fraction(p, index) {
	return index / (closes(p) ? p.width : Math.max(1, p.width - 1));
}
/** The colors the diamonds take along one run of the ramp, in order, before any checker. */
function ramp_colors(p) {
	const steps = period(p) > 1 ? p.width : 1;
	return Array.from({ length: steps }, (_, index) => ramp_color(p, ramp_fraction(p, index)));
}
/**
* Where in the ramp's period a diamond is, 0 up to `period(p)`.
* @param k Horizontal position of its center, in half-sizes.
* @param j Vertical position of its center, in half-sizes; of the same parity as `k`.
*/
function period_index(p, k, j) {
	A(mod(k - j, 2) === 0, `(${k}, ${j}) is not a diamond center`);
	const i = layout_position(p, k, j);
	return mod((p.reverse ? -i : i) + p.offset, period(p));
}
/**
* How far apart the mirrors are that the strapwork repeats by, in half-sizes; so it repeats after
* as many diamonds. It has to be even, or the mirrors would swap the shades of the grid-centered
* diamonds. With 6, a strapwork is only nine choices, so a test can look at every one there is.
*/
var STRAPWORK_SIDE = 6;
/**
* Which of its step's two shades the diamond centered at (k, j) half-sizes has: an index into
* `period_colors`.
*
* In a checkerboard, grid-centered diamonds have the first and corner-centered ones the second,
* and the two alternate along every row and diagonal.
*
* In strapwork, the grid-centered diamonds alternate among themselves. So each corner-centered
* one touches two of either shade, across from each other, and takes the shade of one pair or the
* other, which it joins into a strap. The four diamonds around a corner are then never all alike:
* whatever the choices, every strap and every gap is exactly one diamond wide. This is the rule
* of the "Kufi modules" in Sarhangi, Jablan and Sazdanovic, "Modularity in Medieval Persian
* Mosaics" (Bridges 2004).
*/
function shade_index(p, k, j) {
	const grid_centered = mod(k, 2) === 0;
	if (p.strapwork === 0) return grid_centered ? 0 : 1;
	if (grid_centered) return mod((k + j) / 2, 2) === 0 ? 0 : 1;
	const column = (fold(k, STRAPWORK_SIDE) - 1) / 2;
	const row = (fold(j, STRAPWORK_SIDE) - 1) / 2;
	return (p.strapwork >> 3 * row + column & 1) === 0 ? 0 : 1;
}
/**
* The colors of one whole period of the ramp, out and, if it turns back, back again, in each of
* the two shades that the checker sets apart. The first is the darker one for a positive checker.
*/
function period_colors(p) {
	const out = ramp_colors(p);
	const back = out.slice(1, period(p) - p.width + 1).toReversed();
	const run = [...out, ...back];
	A.eq(run.length, period(p));
	const shaded = (by) => run.map(({ l, c, h }) => ({
		l: Math.min(1, Math.max(0, l + by)),
		c,
		h
	}));
	return [shaded(-.5 * p.checker), shaded(.5 * p.checker)];
}
/**
* The smallest rectangle, in px, that repeats the steps of the diamonds without a seam. (For the
* scattered layout, chance could make a smaller one do; this is the one it is made with.)
*
* A shift by one period along a gradient must also be a translation of the lattice onto itself,
* which (m * size, n * size) is for any integers and ((m + 1/2) * size, (n + 1/2) * size) is too.
* Along a row, `period` diamonds are `period` half-sizes: a lattice translation when the period
* is even, and two periods when it is odd. Along a diagonal they are `period` half-sizes each
* way, which no rectangle's side matches, so the tile is a `period`-size square: its sides shift
* the diagonal position by whole periods. A fold comes back around after `2 * fold_length`
* half-sizes, and a zigzag's bands step once every two half-sizes down, or every four if hooked.
* The cells of a column are all alike, and each cell is two steps ahead of the next one to its
* left in the same row, so half a period of cells is enough when the period is even. A shift by
* one period along a row or a column passes a block of the weave along both diagonals, and so
* lands on a block that runs the same way.
*/
function layout_tile_size(p) {
	const n = period(p);
	const along = n % 2 === 0 ? n * p.size / 2 : n * p.size;
	const folds = fold_length(p) * p.size;
	if (n === 1) return {
		width: p.size,
		height: p.size
	};
	switch (p.layout) {
		case "horizontal": return {
			width: along,
			height: p.size
		};
		case "vertical": return {
			width: p.size,
			height: along
		};
		case "diagonal_down":
		case "diagonal_up": return {
			width: n * p.size,
			height: n * p.size
		};
		case "rings":
		case "squares": return {
			width: folds,
			height: folds
		};
		case "zigzag": return {
			width: folds,
			height: n * p.size
		};
		case "hooks": return {
			width: folds + p.size,
			height: 2 * n * p.size
		};
		case "cells": return {
			width: cell_side(p) * along,
			height: cell_side(p) * p.size
		};
		case "weave": return {
			width: n * p.size,
			height: n * p.size
		};
		case "scatter": return {
			width: SCATTER_SIDE * p.size,
			height: SCATTER_SIDE * p.size
		};
	}
}
/**
* The rectangle, in px, that repeats the pattern without a seam: the layout's own, or as many of
* those as it takes for a strapwork to come back around too. A checkerboard fits every layout.
*/
function tile_size(p) {
	const { width, height } = layout_tile_size(p);
	if (p.strapwork === 0 || p.checker === 0) return {
		width,
		height
	};
	const strapwork = STRAPWORK_SIDE * p.size;
	return {
		width: least_common_multiple(width, strapwork),
		height: least_common_multiple(height, strapwork)
	};
}
/** A coordinate for SVG: at most two decimals, no trailing zeros. */
function num(n) {
	return String(Math.round(n * 100) / 100);
}
/**
* The SVG for one tile: every diamond touching it, filled, under the hairlines. Shapes run past
* the tile's edges and are clipped by its viewport, so that neighboring tiles continue them.
* @param area The size in px of the part to draw, from the top left, if not all of the tile; whole diamonds each way.
*/
function tile_svg(p, area = tile_size(p)) {
	check_pattern(p);
	const { width, height } = area;
	const s = p.size;
	A.eq(width % s, 0);
	A.eq(height % s, 0);
	const half = s / 2;
	const colors = period_colors(p).map((run) => run.map(to_hex));
	const parts = [`<rect width="${width}" height="${height}" fill="${to_hex(p.stops[0])}"/>`];
	for (const [parity, reach] of [[1, 1], [0, 0]]) {
		const arm = half + reach;
		const diamonds = /* @__PURE__ */ new Map();
		for (let j = -parity; j <= 2 * height / s + parity; j += 2) for (let k = -parity; k <= 2 * width / s + parity; k += 2) {
			const hex = colors[shade_index(p, k, j)][period_index(p, k, j)];
			const paths = diamonds.get(hex) ?? [];
			paths.push(`M${num(k * half - arm)} ${num(j * half)}l${num(arm)} -${num(arm)} ${num(arm)} ${num(arm)} -${num(arm)} ${num(arm)}z`);
			diamonds.set(hex, paths);
		}
		for (const [hex, paths] of diamonds) parts.push(`<path fill="${hex}" d="${paths.join("")}"/>`);
	}
	if (p.line_width > 0 && p.line_opacity > 0) {
		const lines = [];
		for (let m = 0; (m + .5) * s < width + height; m++) {
			const d = (m + .5) * s;
			lines.push(`M${num(-s)} ${num(d + s)}L${num(d + s)} ${num(-s)}`);
		}
		for (let m = Math.floor(-height / s - .5) + 1; (m + .5) * s < width; m++) {
			const d = (m + .5) * s;
			lines.push(`M${num(d - s)} ${num(-s)}L${num(d + height + s)} ${num(height + s)}`);
		}
		parts.push(`<path fill="none" stroke="${p.line_color}" stroke-opacity="${p.line_opacity}" stroke-width="${p.line_width}" d="${lines.join("")}"/>`);
	}
	return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${parts.join("")}</svg>`;
}
/**
* An SVG document as a `data:` URL fit for CSS `url("...")` and for an `href`. Only the
* characters those cannot carry are escaped; percent-encoding everything would double the size.
*/
function svg_data_uri(svg) {
	return `data:image/svg+xml,${svg.replaceAll("\"", "'").replaceAll("%", "%25").replaceAll("#", "%23").replaceAll("<", "%3C").replaceAll(">", "%3E")}`;
}
// ../../websites/diamond-maker/src/lib/codec.ts
/** `n` held within `bounds`. */
function clamp(n, { min, max }) {
	return Math.min(max, Math.max(min, n));
}
/**
* Encodes a pattern as `key=value&...` with short keys. Numbers keep their full precision,
* so decoding gives the same pattern back. The stops are three lists, one per channel.
*/
function encode_pattern(p) {
	const q = new URLSearchParams({
		s: String(p.size),
		lw: String(p.line_width),
		lc: p.line_color.slice(1),
		lo: String(p.line_opacity),
		L: p.stops.map((stop) => stop.l).join(" "),
		C: p.stops.map((stop) => stop.c).join(" "),
		H: p.stops.map((stop) => stop.h).join(" "),
		sw: String(p.sweep),
		w: String(p.width),
		a: p.layout,
		r: p.repeat,
		o: String(p.offset),
		ch: String(p.checker)
	});
	if (p.reverse) q.set("rv", "1");
	if (p.strapwork !== 0) q.set("st", String(p.strapwork));
	return q.toString();
}
/**
* Decodes what `encode_pattern` produced, or any query string.
* @param query With or without the leading `?`.
*/
function decode_pattern(query) {
	const q = new URLSearchParams(query);
	const d = DEFAULT_PATTERN;
	const number = (key, fallback, bounds, integer = false) => {
		const raw = q.get(key);
		const n = raw === null ? NaN : Number(raw);
		if (!Number.isFinite(n)) return fallback;
		return clamp(integer ? Math.round(n) : n, bounds);
	};
	/** A space-separated list of numbers, the unreadable ones dropped. */
	const numbers = (key, bounds) => {
		return (q.get(key) ?? "").split(" ").filter((raw) => raw !== "").map(Number).filter(Number.isFinite).map((n) => clamp(n, bounds));
	};
	const choice = (key, options, fallback) => {
		const raw = q.get(key);
		return options.find((option) => option === raw) ?? fallback;
	};
	const color = q.get("lc");
	const ls = numbers("L", LIMITS.l);
	const cs = numbers("C", LIMITS.c);
	const hs = numbers("H", LIMITS.h);
	const count = clamp(Math.max(ls.length, cs.length, hs.length), LIMITS.stops);
	let stops = Array.from({ length: count }, (_, i) => ({
		l: ls[i] ?? d.stops[0].l,
		c: cs[i] ?? d.stops[0].c,
		h: hs[i] ?? d.stops[0].h
	}));
	let sweep = number("sw", d.sweep, LIMITS.sweep);
	const mode = q.get("m");
	if (mode === "lightness" && count === 1) {
		const amplitude = number("amp", .08, {
			min: 0,
			max: .5
		});
		const { l, c, h } = stops[0];
		stops = [{
			l: clamp(l - amplitude, LIMITS.l),
			c,
			h
		}, {
			l: clamp(l + amplitude, LIMITS.l),
			c,
			h
		}];
	} else if (mode === "hue") sweep = 360;
	return {
		size: number("s", d.size, LIMITS.size, true),
		line_width: number("lw", d.line_width, LIMITS.line_width),
		line_color: color !== null && is_hex(`#${color}`) ? `#${color.toLowerCase()}` : d.line_color,
		line_opacity: number("lo", d.line_opacity, LIMITS.line_opacity),
		stops,
		sweep,
		width: number("w", d.width, LIMITS.width, true),
		layout: choice("a", LAYOUTS, d.layout),
		repeat: choice("r", REPEATS, d.repeat),
		reverse: q.get("rv") === "1",
		offset: number("o", d.offset, LIMITS.offset, true),
		checker: number("ch", d.checker, LIMITS.checker),
		strapwork: number("st", d.strapwork, LIMITS.strapwork, true)
	};
}
// ../../websites/diamond-maker/src/lib/random.ts
var MOODS = [
	"paper",
	"muted",
	"vivid",
	"night",
	"slate"
];
var MOOD_RANGES = {
	paper: {
		l: [.86, .96],
		c: [.006, .045],
		swing: [.03, .1],
		loudest: .05
	},
	muted: {
		l: [.5, .86],
		c: [.03, .09],
		swing: [.08, .3],
		loudest: .11
	},
	vivid: {
		l: [.5, .8],
		c: [.09, .16],
		swing: [.1, .38],
		loudest: .18
	},
	night: {
		l: [.22, .38],
		c: [.02, .1],
		swing: [.06, .24],
		loudest: .11
	},
	slate: {
		l: [.19, .27],
		c: [.015, .06],
		swing: [.02, .09],
		loudest: .045,
		light_text: {
			lightest: .3,
			strongest: .08,
			size: [48, 160],
			layouts: [
				"rings",
				"squares",
				"hooks",
				"cells",
				"weave",
				"scatter"
			]
		}
	}
};
/** The moods to pick from when none is asked for. Those for light text are too dark and quiet to look at for their own sake. */
var ANY_MOOD = MOODS.filter((mood) => MOOD_RANGES[mood].light_text === void 0);
/** Neighboring diamonds, or the lines on them, must differ by this much on average to be seen at all. */
var FAINTEST = .016;
/** How many good draws are compared for the one least like the last pattern, and how many draws are made to find them. In `slate`, about one draw in fourteen is good. */
var GOOD_DRAWS = 4;
var MOST_DRAWS = 200;
/** Chroma below which a color is too pale to build a palette on: a neutral, not a color. */
var PALE = .03;
/** Draws of every kind that this module makes, from one stream of random numbers. */
var Dice = class {
	rng;
	constructor(rng) {
		this.rng = rng;
	}
	between([low, high]) {
		return low + this.rng() * (high - low);
	}
	/** An integer from `low` to `high`, both included. */
	whole(low, high) {
		return low + Math.floor(this.rng() * (high - low + 1));
	}
	/** Between `low` and `high`, spread evenly over ratios: from 10 to 20 is as far as from 20 to 40. */
	by_ratio([low, high]) {
		return Math.exp(this.between([Math.log(low), Math.log(high)]));
	}
	chance(probability) {
		return this.rng() < probability;
	}
	/** 1 or -1. */
	sign() {
		return this.chance(.5) ? 1 : -1;
	}
	pick(options) {
		return options[Math.floor(this.rng() * options.length)];
	}
	/** A key of `weights`, each as likely as its weight is large. */
	weighted(weights) {
		const entries = Object.entries(weights);
		let left = this.rng() * entries.reduce((sum, [, weight]) => sum + weight, 0);
		for (const [key, weight] of entries) {
			left -= weight;
			if (left < 0) return key;
		}
		return entries.at(-1)[0];
	}
};
/** A color rounded to what the sliders can express, its lightness held short of white and of the dark where hues can no longer be told apart. */
function color(l, c, h) {
	return {
		l: stepped(Math.min(.97, Math.max(.17, l)), .005),
		c: stepped(Math.min(LIMITS.c.max, Math.max(0, c)), .001),
		h: Math.round(mod(h, 360)) % 360
	};
}
/**
* How much lighter than the average hue this one is at its best: a yellow is clean when light
* and muddy when dark, and a blue is the other way around.
*/
function natural_light(h) {
	return .07 * Math.cos((h - 100) * Math.PI / 180);
}
/** `from` with its hue turned by some degrees and its lightness changed, on top of what the new hue asks for. */
function turned(from, turn, by, c = from.c) {
	return color(from.l + by + natural_light(from.h + turn) - natural_light(from.h), c, from.h + turn);
}
/** A fresh color in the ranges of a mood. */
function draw_seed(mood, dice) {
	const h = dice.between([0, 360]);
	return color(dice.between(mood.l) + natural_light(h), dice.between(mood.c), h);
}
var SCHEMES = {
	/** Two shades of one color. */
	shades: (seed, mood, dice) => {
		return {
			stops: [seed, shaded(seed, dice.between(mood.swing) * (seed.l > .55 ? -1 : 1))],
			sweep: 0
		};
	},
	/** Three colors a short way apart around the circle, getting lighter or darker as they go. */
	neighbors: (seed, mood, dice) => {
		const turn = dice.between([22, 55]) * dice.sign();
		const by = dice.between(mood.swing) / 2 * dice.sign();
		return {
			stops: [
				seed,
				turned(seed, turn, by),
				turned(seed, 2 * turn, 2 * by)
			],
			sweep: 0
		};
	},
	/** Two colors well apart around the circle, near each other in lightness. */
	pair: (seed, mood, dice) => {
		const by = dice.between(mood.swing) / 2 * dice.sign();
		return {
			stops: [seed, turned(seed, dice.between([60, 180]) * dice.sign(), by, dice.between(mood.c))],
			sweep: 0
		};
	},
	/** Two colors across the circle from each other, meeting at a neutral: a light one, or a dark one in the dark. */
	through_neutral: (seed, mood, dice) => {
		const by = Math.max(.08, dice.between(mood.swing)) * (seed.l < .4 ? -1 : 1);
		return {
			stops: [
				seed,
				color(seed.l + by, dice.between([0, .02]), dice.between([0, 360])),
				turned(seed, dice.between([120, 240]), 0)
			],
			sweep: 0
		};
	},
	/** Quiet shades of one color and then a brighter one from across the circle. */
	accent: (seed, mood, dice) => {
		const by = dice.between(mood.swing) / 2 * dice.sign();
		const quiet = color(seed.l, seed.c / 2, seed.h);
		return {
			stops: [
				quiet,
				shaded(quiet, by),
				quiet,
				turned(seed, dice.between([130, 230]), 2 * by, Math.max(mood.c[1], .07))
			],
			sweep: 0
		};
	},
	/** From dark to light through a stretch of the hue circle, most colorful halfway, as the sky does it. */
	dusk: (seed, mood, dice) => {
		const count = dice.whole(4, 5);
		const travel = dice.between([80, 200]) * dice.sign();
		const far = seed.l + Math.max(.2, 1.6 * dice.between(mood.swing)) * (seed.l > .55 ? -1 : 1);
		return {
			stops: Array.from({ length: count }, (_, i) => {
				const t = i / (count - 1);
				return i === 0 ? seed : turned(seed, travel * t, (far - seed.l) * t, seed.c * (1 + .5 * Math.sin(Math.PI * t)));
			}),
			sweep: 0
		};
	},
	/** One color swept a part of the way around the circle; it needs some chroma to show its hues. */
	arc: (seed, _mood, dice) => ({
		stops: [{
			...seed,
			c: Math.max(seed.c, .04)
		}],
		sweep: Math.round(dice.between([50, 180])) * dice.sign()
	}),
	/** The whole circle. */
	rainbow: (seed, _mood, _dice) => ({
		stops: [{
			...seed,
			c: Math.max(seed.c, .04)
		}],
		sweep: 360
	})
};
var SCHEME_WEIGHTS = {
	shades: 4,
	neighbors: 4,
	pair: 3,
	through_neutral: 4,
	accent: 3,
	dusk: 4,
	arc: 2,
	rainbow: 1
};
var LAYOUT_WEIGHTS = {
	horizontal: 2,
	vertical: 1.5,
	diagonal_down: 1,
	diagonal_up: 1,
	rings: 3,
	squares: 2,
	zigzag: 2,
	hooks: 2,
	cells: 3,
	weave: 2.5,
	scatter: 2.5
};
/**
* The layouts whose figure is many diamonds across both ways, so that it wants fewer steps and
* smaller diamonds than a gradient does; with the most steps for each. A block of the weave is as
* wide as the whole period, which is nearly twice the steps when the ramp turns back.
*/
var FIGURES = {
	rings: 10,
	squares: 10,
	zigzag: 10,
	hooks: 10,
	cells: 10,
	weave: 6,
	scatter: 10
};
/**
* Whether a strapwork goes well with a ramp in a layout. It is a figure itself: it suits one
* color or a gradient along a line, and gets lost in another figure.
*/
function suits_strapwork(ramp, layout) {
	return is_flat(ramp) || !(layout in FIGURES);
}
/**
* A palette that has every kept color in its place and new ones, which go with them, in between.
* @param keep As `random_pattern` has it, with at least one color.
*/
function grow_around(keep, scheme, mood, dice) {
	const anchor = keep.findIndex((stop) => stop !== null && stop.c >= PALE);
	const fresh = draw_seed(mood, dice);
	const seed = keep[anchor] ?? {
		...fresh,
		c: Math.max(fresh.c, .06)
	};
	const grown = SCHEMES[scheme](seed, mood, dice);
	if (keep.length === 1) return {
		stops: [keep[0]],
		sweep: anchor === 0 && grown.stops.length === 1 ? grown.sweep : 0
	};
	const stops = resampled(grown, keep.length).stops.map(({ l, c, h }) => color(l, c, h));
	const pool = anchor >= 0 ? stops.slice(1) : stops;
	if (anchor > (keep.length - 1) / 2) pool.reverse();
	return {
		stops: keep.map((stop, i) => stop ?? (anchor >= 0 ? pool.shift() : pool[i])),
		sweep: 0
	};
}
/** Lines to go over a palette on diamonds of a size: a hairline mostly, a faint band now and then, or an inlay in a color of its own. */
function draw_lines(stops, size, mood, dice) {
	const widest = widest_line_width(size);
	const dark = stops.reduce((sum, stop) => sum + stop.l, 0) / stops.length > .5 !== dice.chance(.15);
	const plain = dark ? "#000000" : "#ffffff";
	switch (dice.weighted({
		hairline: 11,
		band: 5,
		inlay: 4
	})) {
		case "hairline": return {
			line_width: dice.pick([
				0,
				.5,
				1,
				1,
				1,
				1.5,
				2
			]),
			line_color: plain,
			line_opacity: stepped(dice.between([.03, .25]), .01)
		};
		case "band": return {
			line_width: Math.round(dice.between([.1, .6]) * widest),
			line_color: plain,
			line_opacity: stepped(dice.between([.03, .25]), .01)
		};
		case "inlay": {
			const from = stops.toSorted((a, b) => dark ? a.l - b.l : b.l - a.l)[0];
			const by = Math.max(.05, dice.between(mood.swing)) * (dark ? -1 : 1);
			return {
				line_width: Math.max(1, Math.round(dice.between([.06, .35]) * widest)),
				line_color: to_hex(shaded(from, by)),
				line_opacity: stepped(dice.between([.4, 1]), .01)
			};
		}
	}
}
/** One draw, not yet looked at. The arguments are `random_pattern`'s. */
function draw_pattern(mood, keep, dice) {
	const pinned = keep.some((stop) => stop !== null);
	const scheme = dice.weighted(SCHEME_WEIGHTS);
	const layout = mood.light_text ? dice.pick(mood.light_text.layouts) : dice.weighted(LAYOUT_WEIGHTS);
	const seed = draw_seed(mood, dice);
	const single = dice.chance(1 / 6) && (!pinned || keep.length === 1);
	const ramp = pinned ? grow_around(keep, scheme, mood, dice) : SCHEMES[scheme](seed, mood, dice);
	const { stops, sweep } = single ? {
		stops: [pinned ? keep[0] : seed],
		sweep: 0
	} : ramp;
	const size = Math.round(dice.by_ratio(mood.light_text?.size ?? (layout in FIGURES ? [14, 80] : [14, 130])));
	const most = FIGURES[layout] ?? (stops.length === 1 ? 24 : 16);
	const flat = is_flat({
		stops,
		sweep
	});
	const shades = flat || dice.chance(.35);
	const straps = shades && suits_strapwork({
		stops,
		sweep
	}, layout) && dice.chance(.5);
	const checker = shades ? dice.between(straps ? [.04, .12] : [.02, flat ? .08 : .1]) : 0;
	return {
		size,
		...draw_lines(stops, size, mood, dice),
		stops,
		sweep,
		width: Math.max(stops.length, dice.whole(stops.length === 1 ? 4 : 3, most)),
		layout,
		repeat: dice.chance(closes({
			stops,
			sweep
		}) ? .8 : .25) ? "cycle" : "bounce",
		reverse: dice.chance(.5),
		offset: 0,
		checker: stepped(checker, .005) * (checker > 0 && dice.chance(.5) ? -1 : 1),
		strapwork: straps ? dice.whole(1, LIMITS.strapwork.max) : 0
	};
}
/** The mean of some numbers, at least one. */
function mean(numbers) {
	return numbers.reduce((sum, n) => sum + n, 0) / numbers.length;
}
/** How much neighboring diamonds differ, on average and at most, and how much the lines differ from what they lie on, on average; all as `color_difference`s. */
function contrast(p) {
	const colors = period_colors(p).map((run) => run.map(to_gamut));
	const color_at = (k, j) => colors[shade_index(p, k, j)][period_index(p, k, j)];
	const across = [];
	const columns = p.layout === "cells" ? 2 * layout_tile_size(p).width / p.size : 24;
	for (let j = 0; j < 24; j++) for (let k = mod(j, 2); k < columns; k += 2) across.push(color_difference(color_at(k, j), color_at(k + 1, j + 1)), color_difference(color_at(k, j), color_at(k - 1, j + 1)));
	const line = from_hex(p.line_color);
	const lines = p.line_width > 0 ? p.line_opacity * mean(colors.flat().map((under) => color_difference(line, under))) : 0;
	return {
		diamonds: mean(across),
		strongest: Math.max(...across),
		lines
	};
}
/** The lightness of the lightest diamond, or of the lines over it if those are lighter. */
function lightest(p) {
	const diamond = Math.max(...period_colors(p).flat().map(({ l }) => l));
	const line = p.line_width > 0 ? p.line_opacity * (from_hex(p.line_color).l - diamond) : 0;
	return diamond + Math.max(0, line);
}
/** How much too faint, too loud and too light for its mood a pattern is, all added up, and 1 more for a strapwork that doesn't suit it; 0 when it is good. */
function fault(p, { loudest, light_text }) {
	const { diamonds, strongest, lines } = contrast(p);
	const faults = [FAINTEST - diamonds - lines, diamonds - loudest];
	if (light_text) faults.push(lines - loudest, strongest - light_text.strongest, lightest(p) - light_text.lightest);
	if (p.strapwork !== 0 && !suits_strapwork(p, p.layout)) faults.push(1);
	return faults.reduce((sum, by) => sum + Math.max(0, by), 0);
}
/** The average color of a pattern's diamonds, any checker aside. */
function average_color(p) {
	const colors = period_colors({
		...p,
		checker: 0
	})[0].map(to_gamut);
	const x = mean(colors.map(({ c, h }) => c * Math.cos(h * Math.PI / 180)));
	const y = mean(colors.map(({ c, h }) => c * Math.sin(h * Math.PI / 180)));
	return {
		l: mean(colors.map(({ l }) => l)),
		c: Math.hypot(x, y),
		h: Math.atan2(y, x) * 180 / Math.PI
	};
}
/** What tells a pattern's shapes from those of others, roughly. One color looks the same in every layout, so only its strapwork, or the lack of one, counts. */
function figure(p) {
	if (period(p) > 1) return p.layout;
	return p.strapwork === 0 || p.checker === 0 ? "plain" : "strapwork";
}
/** How different two patterns look, roughly: their average colors, their figures and the scale of their diamonds. */
function pattern_difference(a, b) {
	return color_difference(average_color(a), average_color(b)) + (figure(a) === figure(b) ? 0 : .15) + .15 * Math.min(1, Math.abs(Math.log2(a.size / b.size)));
}
/**
* Draws until a few draws are good, and takes the one of them least like `unlike`. Kept colors
* can be too alike or too far apart for any draw to be good; then the nearest to good is taken.
*/
function best_draw(draw, unlike, mood) {
	const good = [];
	let nearest;
	let least = 1e400;
	for (let i = 0; i < MOST_DRAWS && good.length < GOOD_DRAWS; i++) {
		const p = draw();
		const off = fault(p, mood);
		if (off === 0) good.push(p);
		if (off < least) {
			least = off;
			nearest = p;
		}
	}
	const best = good.toSorted((a, b) => pattern_difference(b, unlike) - pattern_difference(a, unlike))[0] ?? nearest;
	check_pattern(best);
	return best;
}
/**
* A new pattern.
* @param unlike A pattern to get away from, usually the one being replaced.
*/
function random_pattern(unlike, { mood, keep = [], rng = Math.random } = {}) {
	const dice = new Dice(rng);
	const ranges = MOOD_RANGES[mood ?? dice.pick(ANY_MOOD)];
	return best_draw(() => draw_pattern(ranges, keep, dice), unlike, ranges);
}
exports.DEFAULT_PATTERN = DEFAULT_PATTERN;
exports.decode_pattern = decode_pattern;
exports.encode_pattern = encode_pattern;
exports.pattern_difference = pattern_difference;
exports.random_pattern = random_pattern;
exports.svg_data_uri = svg_data_uri;
exports.tile_size = tile_size;
exports.tile_svg = tile_svg;
return exports;
})({});
