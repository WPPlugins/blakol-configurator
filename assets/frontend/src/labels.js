/**
 * Translated frontend labels, read from `window.blakolCfwBoot.labels` or, in
 * the cart's Edit window, `window.blakolCfwCartEdit.labels`. PHP translates
 * them before they reach the page.
 *
 * When neither map has the key, the English fallback is returned.
 */

/**
 * Look up a label by key, or return `fallback` when the page data lacks it.
 *
 * @param {string} key      Lowercase identifier (matches the PHP map key).
 * @param {string} fallback English source text.
 * @return {string} The translated string, or the fallback.
 */
export function label(key, fallback) {
	const main = typeof window !== 'undefined' ? window.blakolCfwBoot : null;
	if (main && main.labels && typeof main.labels[key] === 'string') {
		return main.labels[key];
	}
	const cartEdit =
		typeof window !== 'undefined' ? window.blakolCfwCartEdit : null;
	if (
		cartEdit &&
		cartEdit.labels &&
		typeof cartEdit.labels[key] === 'string'
	) {
		return cartEdit.labels[key];
	}
	return fallback;
}

/**
 * The label of the button that completes a FORM inside a modal.
 *
 * When the modal has its own open button, the final button uses the FORM's
 * "Add to cart button label". When the shop's button opens the modal, that
 * label names the opening ("Customize"), so the final button keeps "Add to
 * cart".
 *
 * @param {Object|null} settings   The FORM's payload settings.
 * @param {boolean}     ownTrigger Whether the modal is opened by its own button.
 * @return {string} The label.
 */
export function finishLabel(settings, ownTrigger) {
	const own =
		ownTrigger && settings && typeof settings.add_to_cart_label === 'string'
			? settings.add_to_cart_label.trim()
			: '';
	return own !== '' ? own : label('add_to_cart', 'Add to cart');
}
