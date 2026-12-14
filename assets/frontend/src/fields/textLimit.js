/**
 * The most characters a shopper can type into one text box.
 *
 * Matches `AbstractFieldType::DEFAULT_MAX_VALUE_LENGTH`; keep the two equal.
 * A safety ceiling, not a design limit: very long text can break the cart
 * page. The browser stops typing and trims pastes at this length, and the
 * server cuts anything longer.
 */
export const DEFAULT_MAX_LENGTH = 10000;

/**
 * The longest valid email address, 254 characters (the mail transport
 * limit). Matches `EmailField::MAX_LENGTH`. Without it, the browser's
 * validation bubble would repeat a huge pasted value.
 */
export const EMAIL_MAX_LENGTH = 254;

/**
 * Give a text control its length limit: the field's `max_length` when set,
 * otherwise the built-in ceiling, as the server applies them.
 *
 * @param {HTMLInputElement|HTMLTextAreaElement} control The text control.
 * @param {Object}                               config  The field's config (may be empty).
 */
export function applyMaxLength(control, config) {
	const own = Number(config && config.max_length) || 0;
	control.maxLength = own > 0 ? own : DEFAULT_MAX_LENGTH;
}
