/**
 * Client-side money formatter that mirrors WooCommerce's `wc_price()`, so
 * live prices match the rest of the store.
 *
 * `Helpers\CurrencyFormat` on the server decides the symbol, position,
 * decimals and separators and sends them in the boot context
 * (`currency_format`) and the cart-view payload (`pricing.currencyFormat`).
 * This module only applies them. It has no dependencies, so both the product
 * page and the cart bundles can use it.
 */

import { contextFor } from './bootContext';

const POSITIONS = ['left', 'right', 'left_space', 'right_space'];

/** Non-breaking space — WooCommerce's `_space` price formats use `&nbsp;`. */
const NBSP = String.fromCharCode(0xa0);

/**
 * Turn the snake_case params from `CurrencyFormat::params()`, possibly
 * partial or missing, into the shape {@link formatMoney} expects. Missing
 * fields fall back to WooCommerce's defaults.
 *
 * @param {Object} raw Server params, or anything (guarded).
 * @return {{symbol:string, position:string, decimals:number, decimalSep:string, thousandSep:string}} The normalised, client-safe format.
 */
export function normalizeCurrencyFormat(raw) {
	const src = raw && typeof raw === 'object' ? raw : {};
	const position = POSITIONS.includes(src.position) ? src.position : 'left';
	const decimals =
		typeof src.decimals === 'number' && isFinite(src.decimals)
			? Math.max(0, Math.min(6, Math.floor(src.decimals)))
			: 2;
	return {
		symbol: typeof src.symbol === 'string' ? src.symbol : '',
		position,
		decimals,
		decimalSep:
			typeof src.decimal_sep === 'string' && src.decimal_sep !== ''
				? src.decimal_sep
				: '.',
		thousandSep:
			typeof src.thousand_sep === 'string' ? src.thousand_sep : '',
	};
}

/**
 * The store's currency format for a FORM, read from its evaluation context
 * (see `bootContext.js`), with WooCommerce defaults when there is none.
 *
 * Pass the Form whenever there is one: the page boot context exists on
 * product pages only, and the cart's Edit window carries the format in the
 * FORM's own context.
 *
 * @param {Object} [form] The Form controller (or anything with `.payload`).
 * @return {{symbol:string, position:string, decimals:number, decimalSep:string, thousandSep:string}} The currency format.
 */
export function currencyFormatFromBoot(form) {
	return normalizeCurrencyFormat(contextFor(form).currency_format);
}

/**
 * Format an amount the way `wc_price()` does: thousands grouping, decimal
 * separator, then the symbol at `position` (the `_space` variants use a
 * non-breaking space).
 *
 * A negative amount gets a leading `-` before the symbol. Callers that show
 * their own `+` or `−` sign pass the absolute value.
 *
 * @param {number} amount Store-currency amount.
 * @param {Object} fmt    Normalised format (see {@link normalizeCurrencyFormat}).
 *                        A raw server object is accepted too and normalised.
 * @return {string} The formatted money string.
 */
export function formatMoney(amount, fmt) {
	const f =
		fmt && typeof fmt.decimalSep === 'string'
			? fmt
			: normalizeCurrencyFormat(fmt);

	const num = typeof amount === 'number' && isFinite(amount) ? amount : 0;
	const negative = num < 0;
	const fixed = Math.abs(num).toFixed(f.decimals);

	const dot = fixed.indexOf('.');
	let intPart = dot === -1 ? fixed : fixed.slice(0, dot);
	const fracPart = dot === -1 ? '' : fixed.slice(dot + 1);

	if (f.thousandSep) {
		intPart = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, f.thousandSep);
	}

	const numStr =
		f.decimals > 0 && fracPart !== ''
			? intPart + f.decimalSep + fracPart
			: intPart;

	let out;
	switch (f.position) {
		case 'right':
			out = numStr + f.symbol;
			break;
		case 'left_space':
			out = f.symbol + NBSP + numStr;
			break;
		case 'right_space':
			out = numStr + NBSP + f.symbol;
			break;
		case 'left':
		default:
			out = f.symbol + numStr;
			break;
	}

	return negative ? '-' + out : out;
}
