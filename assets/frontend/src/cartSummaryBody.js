/**
 * A cart line's configuration summary as DOM: the "Your selections" list and
 * the optional price breakdown. The modal and the inline panel both use it,
 * so the two views always match.
 *
 * Every element has both a `blakol-cfw-cart-summary__*` class, which new
 * styles should target, and a `blakol-cfw-cart-modal__*` class kept for
 * themes that already style it.
 */

import { buildAnswerTable, isAnswerGrid } from './answerTable';
import { formatMoney, normalizeCurrencyFormat } from './money';

/**
 * Append a label / value pair to a pricing breakdown list.
 *
 * @param {HTMLElement} list  The `<dl>` to append into.
 * @param {string}      label Row label.
 * @param {string}      value Formatted money string.
 */
function appendPricingRow(list, label, value) {
	const dt = document.createElement('dt');
	dt.className =
		'blakol-cfw-cart-summary__pricing-label blakol-cfw-cart-modal__pricing-label';
	dt.textContent = label;
	const dd = document.createElement('dd');
	dd.className =
		'blakol-cfw-cart-summary__pricing-value blakol-cfw-cart-modal__pricing-value';
	dd.textContent = value;
	list.appendChild(dt);
	list.appendChild(dd);
}

/**
 * A section heading (`Your selections`, `Price breakdown`).
 *
 * @param {string} text Heading text.
 * @return {HTMLElement} The heading element.
 */
function heading(text) {
	const el = document.createElement('h3');
	el.className =
		'blakol-cfw-cart-summary__section-heading blakol-cfw-cart-modal__section-heading';
	el.textContent = text;
	return el;
}

/**
 * Build the summary body for one cart line.
 *
 * @param {Object}  payload              Parsed view payload for the line.
 * @param {Object}  [options]            Render options.
 * @param {boolean} [options.showPrices] Whether to render the price breakdown.
 *                                       Default true; the inline panel passes
 *                                       the `cart_summary_show_prices` option.
 * @param {boolean} [options.headings]   Whether to render the "Your selections"
 *                                       heading. The inline panel has its own
 *                                       title and turns it off.
 * @return {DocumentFragment} Selections list, plus pricing when present.
 */
export function buildSummaryBody(payload, options) {
	const opts = options || {};
	const showPrices = opts.showPrices !== false;
	const withHeadings = opts.headings !== false;
	const frag = document.createDocumentFragment();

	if (withHeadings) {
		frag.appendChild(heading(payload.labels.selections));
	}

	const selList = document.createElement('dl');
	selList.className =
		'blakol-cfw-cart-summary__selections blakol-cfw-cart-modal__selections';
	payload.selections.forEach((sel) => {
		// One wrapper per answer for the "label above the value" layout; the
		// side-by-side layout ignores it (`display: contents`).
		const pair = document.createElement('div');
		pair.className = 'blakol-cfw-cart-summary__selection';
		const dt = document.createElement('dt');
		dt.className =
			'blakol-cfw-cart-summary__selection-label blakol-cfw-cart-modal__selection-label';
		dt.textContent = sel.label;
		const dd = document.createElement('dd');
		dd.className =
			'blakol-cfw-cart-summary__selection-value blakol-cfw-cart-modal__selection-value';
		// Typed text keeps its spaces and line breaks (`white-space: pre-wrap`).
		if (sel.verbatim) {
			dd.classList.add(
				'blakol-cfw-cart-summary__selection-value--verbatim',
				'blakol-cfw-cart-modal__selection-value--verbatim'
			);
		}
		// `display` is cart_display() output, already escaped by the server:
		// plain text, or HTML chips for swatch fields. innerHTML is
		// therefore safe. A data table also sends a grid and is drawn as a
		// full-width table.
		if (isAnswerGrid(sel.table)) {
			pair.classList.add('blakol-cfw-cart-summary__selection--table');
			dd.appendChild(buildAnswerTable(sel.table, sel.label));
		} else {
			dd.innerHTML = sel.display;
		}
		pair.appendChild(dt);
		pair.appendChild(dd);
		selList.appendChild(pair);
	});
	frag.appendChild(selList);

	// Pricing section, only when the server sent a breakdown and the caller
	// wants prices.
	if (
		!showPrices ||
		!payload.pricing ||
		!Array.isArray(payload.pricing.breakdown)
	) {
		return frag;
	}

	// Currency format from the payload (as `wc_price()` uses it), with
	// WooCommerce defaults when missing.
	const fmt = normalizeCurrencyFormat(payload.pricing.currencyFormat);

	frag.appendChild(heading(payload.labels.pricing));

	const pricingList = document.createElement('dl');
	pricingList.className =
		'blakol-cfw-cart-summary__pricing blakol-cfw-cart-modal__pricing';

	appendPricingRow(
		pricingList,
		payload.labels.base,
		formatMoney(payload.pricing.base, fmt)
	);

	payload.pricing.breakdown.forEach((item) => {
		const label = item.label || item.fieldKey || '';
		const amount = typeof item.amount === 'number' ? item.amount : 0;
		if (label === '') {
			return;
		}
		appendPricingRow(pricingList, label, formatMoney(amount, fmt));
	});

	const totalDt = document.createElement('dt');
	totalDt.className =
		'blakol-cfw-cart-summary__pricing-label blakol-cfw-cart-modal__pricing-label blakol-cfw-cart-summary__pricing-label--total blakol-cfw-cart-modal__pricing-label--total';
	totalDt.textContent = payload.labels.total;
	const totalDd = document.createElement('dd');
	totalDd.className =
		'blakol-cfw-cart-summary__pricing-value blakol-cfw-cart-modal__pricing-value blakol-cfw-cart-summary__pricing-value--total blakol-cfw-cart-modal__pricing-value--total';
	totalDd.textContent = formatMoney(payload.pricing.total, fmt);
	pricingList.appendChild(totalDt);
	pricingList.appendChild(totalDd);

	frag.appendChild(pricingList);

	return frag;
}
