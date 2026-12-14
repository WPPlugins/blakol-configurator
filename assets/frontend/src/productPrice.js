/**
 * Shows the live total of a FORM answered on the product page (embedded, or
 * a routed FORM's entry step) in the page's own price, the way WooCommerce
 * updates it when a shopper picks a variation.
 *
 * The price element belongs to the theme. When none is found, nothing is
 * changed. The element is looked up again on every update, because
 * WooCommerce replaces it on a variation change. A theme can supply its own
 * selectors through the `blakol_cfw_product_price_selectors` PHP filter,
 * which reaches the page in the boot payload.
 *
 * On a variable product WooCommerce also prints the chosen variation's price
 * above "Add to cart". The total is written there too, and a watcher puts it
 * back each time WooCommerce redraws that block.
 */

import { Events, on } from './EventBus';
import { currencyFormatFromBoot, formatMoney } from './money';

/**
 * Fallback selectors, used only when the boot payload has no list (for
 * example an older cached page). The real list comes from `ScriptLoader`.
 */
const FALLBACK_SELECTORS = [
	'.summary .price',
	'.entry-summary .price',
	'.wp-block-woocommerce-product-price',
	'.wc-block-components-product-price',
	'p.price',
];

/**
 * Selectors too broad to use outside a product container, where they could
 * match a related product's price. Skipped when there is no container.
 */
const NEEDS_PRODUCT_SCOPE = ['p.price', '.price'];

/** Marks the number this module wrote into a price element. */
const LIVE_CLASS = 'blakol-cfw-live-price';

/**
 * WooCommerce's block for the chosen variation, and the price inside it.
 * The block is always present; its contents change with the variation.
 */
const VARIATION_BLOCK = '.single_variation';
const VARIATION_PRICE = '.woocommerce-variation-price .price';

/**
 * The selectors to try, in order.
 *
 * An empty list switches the live price off (the filter returned `[]`); only
 * a payload with no list at all uses the fallbacks.
 *
 * @return {string[]} Selector list; empty = write nowhere.
 */
function priceSelectors() {
	const boot = typeof window !== 'undefined' ? window.blakolCfwBoot : null;
	const fromBoot = boot && boot.priceSelectors;
	return Array.isArray(fromBoot) ? fromBoot : FALLBACK_SELECTORS;
}

/**
 * The element holding this product's displayed price, or null.
 *
 * @param {HTMLElement} root The FORM root, used to find the product it is in.
 * @return {HTMLElement|null} The price element.
 */
function findPriceElement(root) {
	const container = root.closest ? root.closest('.product') : null;
	const scope = container || document;
	const selectors = priceSelectors();
	for (let i = 0; i < selectors.length; i++) {
		const selector = selectors[i];
		if (!container && NEEDS_PRODUCT_SCOPE.indexOf(selector) !== -1) {
			continue;
		}
		const found = scope.querySelector(selector);
		if (found) {
			return found;
		}
	}
	return null;
}

/**
 * A writer for one price element: a text replaces the theme's markup, and
 * `null` restores it.
 *
 * The theme's markup is saved again whenever our number is not in the
 * element, so a redrawn price, sale price or range comes back as it is now.
 *
 * @param {function(): (HTMLElement|null)} find Finds the element, on every call.
 * @return {function(?string): void} The writer.
 */
function priceSlot(find) {
	let original = null;
	return (text) => {
		const el = find();
		if (!el) {
			return;
		}
		let span = el.querySelector('.' + LIVE_CLASS);
		if (!span) {
			original = el.innerHTML;
		}
		if (text === null) {
			if (span && original !== null) {
				el.innerHTML = original;
			}
			return;
		}
		if (!span) {
			span = document.createElement('span');
			span.className = LIVE_CLASS;
			el.replaceChildren(span);
		}
		// The currency symbol comes from store settings and must not be parsed
		// as HTML. Written only on change, since the variation watcher sees
		// every write.
		if (span.textContent !== text) {
			span.textContent = text;
		}
	};
}

/**
 * Mirror a FORM's live total into the product page's price.
 *
 * @param {import('./Form').Form} form The Form controller.
 * @param {HTMLElement}           root The FORM root element.
 * @return {void}
 */
export function bindProductPrice(form, root) {
	const boot = typeof window !== 'undefined' ? window.blakolCfwBoot : null;
	// Only an explicit `false` turns this off; a missing flag means enabled.
	if (boot && boot.livePrice === false) {
		return;
	}

	const fmt = currencyFormatFromBoot(form);
	const scope = (root.closest && root.closest('.product')) || document;
	const headline = priceSlot(() => findPriceElement(root));
	// WooCommerce's own element, not a selector, but an empty selector list
	// turns it off too.
	const variation = priceSlot(() =>
		priceSelectors().length ? scope.querySelector(VARIATION_PRICE) : null
	);
	// The formatted total, or null while nothing is priced so the theme's
	// markup stays.
	let live = null;

	on(Events.PRICE_CALCULATED, (event) => {
		const detail = event && event.detail ? event.detail : {};
		if (detail.formId !== form.formId) {
			return;
		}
		const total = Number(detail.totalPrice);
		if (!isFinite(total)) {
			return;
		}
		live =
			total === Number(detail.basePrice) ? null : formatMoney(total, fmt);
		headline(live);
		variation(live);
	});

	// Put the total back after WooCommerce redraws the variation price.
	const block = scope.querySelector(VARIATION_BLOCK);
	if (block && typeof MutationObserver !== 'undefined') {
		new MutationObserver(() => {
			if (live !== null) {
				variation(live);
			}
		}).observe(block, { childList: true, subtree: true });
	}
}

export default bindProductPrice;
