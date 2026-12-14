/**
 * Frontend field-type registry.
 *
 * The storefront counterpart of `src/FieldTypes/Registry.php`. Each handler
 * registers itself on module load by calling {@link register} with its type
 * id, the same id PHP uses (`text`, `textarea`, `number`, `email`, `select`).
 *
 * Handler signature:
 *
 * ```js
 * (field, form, container) => void
 * ```
 *
 *   - `field`     The compiled-JSON field payload (one entry from
 *                 `payload.fields`).
 *   - `form`      The Form controller; handlers call `form.setValue(
 *                 field.key, value )` on input changes.
 *   - `container` The DOM node to append the rendered field into
 *                 (`<div class="blakol-cfw-form__fields">`).
 *
 * Callers skip unregistered types silently ({@see Modes/Embedded#renderFields}),
 * so a type with no handler in this bundle, or a third-party type whose
 * handler loads separately, does not break the FORM.
 */

/** @type {Map<string, (field: Object, form: import('../Form').Form, container: HTMLElement) => void>} */
const handlers = new Map();

/**
 * Register a handler for a field type. A later registration for the same
 * type replaces the earlier one. PHP decides which types a page may show.
 *
 * @param {string}   type   Field type id (matches the PHP type id).
 * @param {Function} render Render function `(field, form, container) => void`.
 */
export function register(type, render) {
	if (
		typeof type !== 'string' ||
		type === '' ||
		typeof render !== 'function'
	) {
		return;
	}
	handlers.set(type, render);
}

/**
 * Look up the render function for a type. Returns `undefined` when
 * no handler is registered.
 *
 * @param {string} type Field type id.
 * @return {((field: Object, form: import('../Form').Form, container: HTMLElement) => void) | undefined} Render function or undefined.
 */
export function get(type) {
	return handlers.get(type);
}

/**
 * List every registered type id, in insertion order.
 *
 * @return {string[]} Array of registered type ids.
 */
export function all() {
	return Array.from(handlers.keys());
}

export default { register, get, all };
