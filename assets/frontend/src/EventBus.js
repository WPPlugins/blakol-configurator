/**
 * A thin wrapper over native `CustomEvent`s dispatched on `document`. Every
 * storefront state change goes through it; listeners use the normal
 * `document.addEventListener`.
 *
 * Pass the `Events` constants rather than string literals, so a typo is a
 * reference error instead of an event nobody hears.
 */

/**
 * Identifier → CustomEvent name.
 *
 * These names are public API; renaming one breaks third-party code.
 */
export const Events = Object.freeze({
	FORM_READY: 'blakol-cfw:form:ready',
	FIELD_CHANGE: 'blakol-cfw:field:change',
	CONDITIONS_EVALUATED: 'blakol-cfw:conditions:evaluated',
	VARIATION_CHANGE: 'blakol-cfw:variation:change',
	PRICE_CALCULATED: 'blakol-cfw:price:calculated',
	STEP_ENTER: 'blakol-cfw:step:enter',
	STEP_LEAVE: 'blakol-cfw:step:leave',
	STEP_COMPLETE: 'blakol-cfw:step:complete',
	FORM_SUBMIT: 'blakol-cfw:form:submit',
	FORM_ERROR: 'blakol-cfw:form:error',
});

/**
 * Dispatch a cancelable CustomEvent on `document`.
 *
 * @param {string} name   Event name; should be one of `Events.*` values.
 * @param {Object} detail Payload attached to `event.detail`.
 * @return {boolean} `true` when no listener cancelled the event.
 */
export function dispatch(name, detail = {}) {
	const event = new CustomEvent(name, {
		detail,
		bubbles: false,
		cancelable: true,
	});

	return document.dispatchEvent(event);
}

/**
 * Attach a listener for a configurator event on `document`.
 *
 * @param {string}                       name     Event name.
 * @param {(event: CustomEvent) => void} callback Listener.
 */
export function on(name, callback) {
	document.addEventListener(name, callback);
}

/**
 * Detach a listener. Pass the same `callback` reference given to {@link on}.
 *
 * @param {string}                       name     Event name.
 * @param {(event: CustomEvent) => void} callback The exact listener reference passed to `on()`.
 */
export function off(name, callback) {
	document.removeEventListener(name, callback);
}

/**
 * Default export, for `EventBus.dispatch(...)` style calls.
 */
export default {
	Events,
	dispatch,
	on,
	off,
};
