/**
 * The evaluation context of a FORM: currency, variation and product
 * attributes, plus any keys an extension adds. Conditions, pricing and the step
 * flow all read it.
 *
 * A FORM's own `payload.context` (set for the cart's Edit window) wins over the
 * product page's `window.blakolCfwBoot.context`; the cart page has no boot data.
 */

/**
 * The evaluation context for a FORM: its own payload context when present,
 * else the page-level boot context, else `{}`.
 *
 * Returns a copy, because `ConditionalLogic` changes the context in place.
 *
 * @param {Object} [form] The Form controller (or anything with `.payload`).
 * @return {Object} The context, always a fresh object.
 */
export function contextFor(form) {
	const payload = form && form.payload ? form.payload : null;
	if (payload && payload.context && typeof payload.context === 'object') {
		return { ...payload.context };
	}
	const boot =
		typeof window !== 'undefined' && window.blakolCfwBoot
			? window.blakolCfwBoot
			: null;
	if (boot && boot.context && typeof boot.context === 'object') {
		return { ...boot.context };
	}
	return {};
}

export default contextFor;
