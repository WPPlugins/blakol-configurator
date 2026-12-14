/**
 * Client-side price preview, a mirror of `src/Pricing/Engine.php`.
 *
 * One controller per Form. It recomputes on `blakol-cfw:field:change` and
 * `blakol-cfw:conditions:evaluated` and dispatches
 * `blakol-cfw:price:calculated` with `{ formId, basePrice, addonPrice,
 * totalPrice, breakdown }`.
 *
 * The server's total is the one charged: `CartIntegration` recomputes it with
 * the real line quantity, so the per-unit math must match the PHP engine
 * exactly. The preview's quantity is the one in WooCommerce's quantity box,
 * so quantity tiers and `{quantity}` in a formula show before Add to cart. Modes other than the free ones come from
 * {@link registerPriceMode}. Absolute amounts are scaled by `context.currency_rate`;
 * `percentage` already follows the converted base.
 */

import { contextFor } from './bootContext';
import { Events, dispatch, off, on } from './EventBus';
import { phpRound } from './phpRound';
import { applyFieldPriceFilter } from './priceFilters';

/**
 * Built-in modes; anything else comes from {@link registerPriceMode}. `quantity` is no longer
 * stored (the server's `PricingShape` turns it into `flat`) and charges the
 * flat fee if it still turns up.
 */
const FREE_MODES = ['flat', 'percentage', 'quantity'];

/**
 * Price mode → `(pricing, value, ctx) => number`, a store-currency per-unit
 * amount, for every mode not in {@link FREE_MODES}. Another bundle adds its
 * own with {@link registerPriceMode}; a mode nobody registered previews 0
 * and the server prices it. `ctx` is `{ values, basePrice, quantity,
 * userRole, context }`.
 *
 * @type {Record<string, Function>}
 */
const priceModes = {};

/**
 * Add a price mode. It must match the server's rule of the same id, or the
 * preview differs from the cart total.
 *
 * @param {string}   mode Mode id.
 * @param {Function} fn   `(pricing, value, ctx) => number` (store currency).
 */
export function registerPriceMode(mode, fn) {
	if (typeof mode === 'string' && '' !== mode && typeof fn === 'function') {
		priceModes[mode] = fn;
	}
}

/**
 * Whether a value counts as empty: null, `false`, a blank string or an empty
 * array. Zero is not empty. Mirror of `Engine::is_empty()`.
 *
 * @param {unknown} value Candidate.
 * @return {boolean} Whether the value counts as empty.
 */
function isEmpty(value) {
	if (value === null || value === undefined) {
		return true;
	}
	// An untouched checkbox holds its boolean default, so `false` must be
	// empty or an unticked box would charge its fee. `0` is an answer and
	// stays filled, as in `Form.isEmpty()`.
	if (value === false) {
		return true;
	}
	if (typeof value === 'string' && value.trim() === '') {
		return true;
	}
	if (Array.isArray(value) && value.length === 0) {
		return true;
	}
	return false;
}

/**
 * The quantity in WooCommerce's quantity box (classic or block) of the
 * add-to-cart form a FORM belongs to; 1 without one, as in the cart's edit
 * window, or without a whole number of at least 1.
 *
 * @param {HTMLElement|null|undefined} root The FORM root.
 * @return {number} Line quantity.
 */
function lineQuantity(root) {
	const scope = root && root.closest('form, .product');
	const qty = scope
		? parseInt((scope.querySelector('[name=quantity]') || {}).value, 10)
		: 1;
	return qty > 0 ? qty : 1;
}

/**
 * Round to 2 decimals the way PHP `round($x, 2)` does (half away from
 * zero), via {@link phpRound}. `Math.round` rounds negative half-cents
 * toward +∞, which would not match the server.
 *
 * @param {number} value Raw amount.
 * @return {number} Currency-rounded amount.
 */
function money(value) {
	return phpRound(Number(value), 2);
}

/**
 * Apply a free pricing mode to one unit amount. Mirror of the PHP free
 * rules, which do not depend on the quantity.
 *
 * @param {string} mode      flat | percentage | quantity.
 * @param {number} unit      Configured amount.
 * @param {number} basePrice Product base price.
 * @return {number} Currency contribution.
 */
function applyMode(mode, unit, basePrice) {
	switch (mode) {
		case 'flat':
			return unit;
		case 'percentage':
			return basePrice * (unit / 100);
		case 'quantity':
			// Per-unit rate; the cart line's quantity multiplies it on the
			// server.
			return unit;
		default:
			return 0;
	}
}

export default class PricingEngine {
	/**
	 * @param {import('./Form').default} form Owning Form controller.
	 */
	constructor(form) {
		this.form = form;
		// The product's own price, which for a variable product is its
		// cheapest variation's. `handleVariation()` moves `basePrice` to the
		// chosen variation's price.
		this.productPrice =
			Number(form.payload && form.payload.productPrice) || 0;
		this.basePrice = this.productPrice;
		/**
		 * Variation id → price, from the server. Empty for a product without
		 * variations, and on the cart, where `productPrice` already is the
		 * line's variation price.
		 *
		 * @type {Record<string, number>}
		 */
		this.variationPrices =
			form.payload &&
			form.payload.variationPrices &&
			typeof form.payload.variationPrices === 'object'
				? form.payload.variationPrices
				: {};
		this.fields = Array.isArray(form.payload && form.payload.fields)
			? form.payload.fields
			: [];
		// Currency rate and the rest of the context, resolved by the server (see
		// `bootContext.js`).
		this.context = contextFor(form);
		// Bound once, because `off()` removes handlers by reference.
		this.boundHandler = this.handleEvent.bind(this);
		this.boundVariation = this.handleVariation.bind(this);
		// Recompute when the shopper changes the quantity.
		this.boundQuantity = (e) =>
			e.target.name === 'quantity' && this.recalculate();
	}

	/**
	 * `variation:change` handler: price the FORM from the variation the
	 * shopper chose. With no variation chosen, or one without a price, the
	 * product's own price applies.
	 *
	 * The event is page-wide (one WooCommerce variations form per product),
	 * so it is not filtered by `formId`.
	 *
	 * @param {CustomEvent} e The dispatched event.
	 */
	handleVariation(e) {
		if (this.useVariation(e && e.detail ? e.detail.variationId : 0)) {
			this.recalculate();
		}
	}

	/**
	 * Take the base price of variation `id` (0 / unknown = the product's own).
	 *
	 * @param {number|string} id Variation id.
	 * @return {boolean} Whether the base price changed.
	 */
	useVariation(id) {
		const key = Number(id) || 0;
		const price = key > 0 ? Number(this.variationPrices[key]) : NaN;
		const next = isFinite(price) ? price : this.productPrice;
		const changed = next !== this.basePrice;
		this.basePrice = next;
		return changed;
	}

	/**
	 * field:change / conditions:evaluated handler: recompute when the event
	 * is for this Form or for all Forms.
	 *
	 * @param {CustomEvent} e The dispatched event.
	 */
	handleEvent(e) {
		const detail = e && e.detail ? e.detail : {};
		if (detail.formId === undefined || detail.formId === this.form.formId) {
			this.recalculate();
		}
	}

	/**
	 * Price the Form's current values, skipping fields hidden by conditions
	 * or on a flow branch the shopper is not on. Same algorithm as
	 * `Engine::calculate()` over `ActiveFields::resolve()`.
	 *
	 * @return {{basePrice:number,addonPrice:number,totalPrice:number,breakdown:Array}} Result.
	 */
	calculate() {
		const values = this.form.getValues();
		const hidden = this.form.hiddenFieldKeys || new Set();
		const offBranch = this.form.inactiveBranchFieldKeys || new Set();
		const rate = Number(this.context.currency_rate) || 1;
		const ctx = {
			values,
			basePrice: this.basePrice,
			quantity: lineQuantity(this.form.rootElement),
			userRole:
				typeof this.context.user_role === 'string'
					? this.context.user_role
					: '',
			context: this.context,
		};
		let addon = 0;
		let breakdown = [];

		this.fields.forEach((field) => {
			if (hidden.has(field.key) || offBranch.has(field.key)) {
				return;
			}
			const pricing =
				field.pricing && typeof field.pricing === 'object'
					? field.pricing
					: null;
			const mode = pricing ? pricing.mode || 'none' : 'none';
			const value = values[field.key];

			// The field's own rule. Stays 0 for a field with no rule or a mode
			// nobody registered; the filter below still runs for every field,
			// as in the PHP engine, so an extension can charge it.
			let contribution = 0;
			if (pricing && mode !== 'none') {
				if (FREE_MODES.includes(mode)) {
					// One amount for the whole field once it has a value,
					// whichever option is chosen and however many are ticked.
					// Mirror of Engine::price_single().
					if (!isEmpty(value)) {
						contribution = applyMode(
							mode,
							Number(pricing.amount) || 0,
							this.basePrice
						);
					}
					// `percentage` follows the base; absolute amounts are
					// scaled to the display currency.
					if (mode !== 'percentage') {
						contribution *= rate;
					}
				} else if (typeof priceModes[mode] === 'function') {
					contribution = priceModes[mode](pricing, value, ctx) * rate;
				}
			}

			// Mirror of the PHP `blakol_cfw_field_price_contribution` filter;
			// callbacks come from `window.blakolCfw.registerFieldPriceFilter`.
			// Keep in step with Engine.php.
			contribution = applyFieldPriceFilter(contribution, field, value, {
				mode,
				pricing,
				basePrice: this.basePrice,
				quantity: ctx.quantity,
				values,
				context: this.context,
				rate,
			});

			if (contribution === 0) {
				return;
			}
			contribution = money(contribution);
			addon += contribution;
			breakdown.push({
				fieldKey: field.key,
				label: field.label || field.key,
				amount: contribution,
			});
		});

		addon = money(addon);
		const base = money(this.basePrice);
		// A price never drops below zero. The part of the discounts that
		// cannot be applied is taken off the rows, from the last discount
		// backwards, so base plus rows equals the total. Mirror of
		// Engine::calculate() and Engine::trim_discounts().
		if (base + addon < 0) {
			let excess = money(-(base + addon));
			for (let i = breakdown.length - 1; i >= 0 && excess > 0; i--) {
				const amount = breakdown[i].amount;
				if (amount < 0) {
					const taken = Math.min(excess, -amount);
					excess = money(excess - taken);
					breakdown[i].amount = money(amount + taken);
				}
			}
			breakdown = breakdown.filter(
				(row) => Math.abs(row.amount) >= 0.005
			);
			addon = money(breakdown.reduce((sum, row) => sum + row.amount, 0));
		}
		return {
			basePrice: base,
			addonPrice: addon,
			totalPrice: Math.max(0, money(base + addon)),
			breakdown,
		};
	}

	/** Recompute and dispatch `blakol-cfw:price:calculated`. */
	recalculate() {
		const result = this.calculate();
		dispatch(Events.PRICE_CALCULATED, {
			formId: this.form.formId,
			...result,
		});
	}

	/**
	 * Recompute on value and visibility changes, and emit the first price
	 * right away. Call after ConditionalLogic.mount() and before
	 * Form.notifyReady().
	 */
	mount() {
		on(Events.FIELD_CHANGE, this.boundHandler);
		on(Events.CONDITIONS_EVALUATED, this.boundHandler);
		on(Events.VARIATION_CHANGE, this.boundVariation);
		document.addEventListener('change', this.boundQuantity);
		// A variation may already be chosen; the page-wide watcher announces
		// it only once.
		const logic = this.form.conditionalLogic;
		this.useVariation(
			logic && logic.context ? logic.context.variation_id : 0
		);
		// Also recompute when the active branch changes, which the wizard
		// settles after this engine has handled the same `field:change`.
		this.stopActiveSet =
			typeof this.form.onActiveSetChange === 'function'
				? this.form.onActiveSetChange(() => this.recalculate())
				: null;
		this.recalculate();
	}

	/** Detach listeners. */
	destroy() {
		off(Events.FIELD_CHANGE, this.boundHandler);
		off(Events.CONDITIONS_EVALUATED, this.boundHandler);
		off(Events.VARIATION_CHANGE, this.boundVariation);
		document.removeEventListener('change', this.boundQuantity);
		if (this.stopActiveSet) {
			this.stopActiveSet();
			this.stopActiveSet = null;
		}
	}
}
