/**
 * Rounding that matches PHP, shared by the pricing engine and the price
 * modes an extension adds.
 */

/**
 * Mirror of PHP `round($v, $p)`: half away from zero, with PHP's
 * pre-rounding of floating-point noise, so `phpRound(1.005, 2)` is 1.01 and
 * `phpRound(-2.675, 2)` is -2.68, as on the server.
 *
 * `Math.round` alone rounds halves toward +∞ and differs on negatives. Both
 * the parser's `round()` and the pricing engine's `money()` use this so the
 * browser and the server agree.
 *
 * @param {number} value     Raw number.
 * @param {number} precision Decimal places.
 * @return {number} PHP-equivalent rounded value.
 */
export function phpRound(value, precision) {
	const v = Number(value);
	if (!Number.isFinite(v)) {
		return v;
	}
	const f = 10 ** precision;
	// toPrecision(15) collapses IEEE754 noise the way PHP pre-rounds.
	const n = Number((v * f).toPrecision(15));
	return (Math.sign(n) * Math.round(Math.abs(n))) / f;
}
