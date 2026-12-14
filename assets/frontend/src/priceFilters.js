/**
 * Field-price filters: the browser counterpart of the PHP
 * `blakol_cfw_field_price_contribution` filter in `src/Pricing/Engine.php`.
 *
 * Callbacks may adjust a field's per-unit price contribution. None are
 * registered by default. Each one must match a PHP filter callback, or the
 * product-page preview will differ from the cart total.
 *
 * Register through `window.blakolCfw.registerFieldPriceFilter( fn )`, where
 * `fn` is `( contribution, field, value, ctx ) => number`.
 */

/** @type {Function[]} Registered field-price filters, applied in order. */
const filters = [];

/**
 * Register a field-price filter. Ignored when `fn` isn't a function.
 *
 * The callback receives the running per-unit contribution and the field
 * context and returns the new contribution. A return that is not a number,
 * or is NaN, is ignored.
 *
 * @param {Function} fn The filter callback.
 * @return {void}
 */
export function registerFieldPriceFilter(fn) {
	if (typeof fn === 'function') {
		filters.push(fn);
	}
}

/**
 * Apply every registered filter in turn.
 *
 * @param {number}  contribution Per-unit contribution so far (display currency).
 * @param {Object}  field        The field being priced (payload shape).
 * @param {unknown} value        The field's current value.
 * @param {Object}  ctx          mode / pricing / basePrice / quantity / values / context (the boot context) / rate.
 * @return {number} The final contribution.
 */
export function applyFieldPriceFilter(contribution, field, value, ctx) {
	// Every filter runs for every field, as the PHP filter does.
	let out = contribution;
	for (let i = 0; i < filters.length; i += 1) {
		const next = filters[i](out, field, value, ctx);
		if (typeof next === 'number' && !Number.isNaN(next)) {
			out = next;
		}
	}
	return out;
}
