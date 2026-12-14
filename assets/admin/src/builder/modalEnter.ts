/**
 * What the Enter key does inside a settings window.
 *
 *   - on a switch or checkbox: toggles it, like Space;
 *   - in a one-line text box: presses OK, as in any dialog;
 *   - where Enter already has a meaning (a multi-line box, a button or link,
 *     a list, a dropdown, a suggestion box): left alone.
 *
 * It only inspects the DOM, so it can be tested without the modal.
 */

/** What Enter should do for the focused element. */
export type EnterAction = 'ok' | 'toggle' | null;

/** Text-like `<input>` types, where Enter means "done". */
const TEXT_INPUTS = [
	'text',
	'number',
	'email',
	'url',
	'tel',
	'search',
	'password',
	'date',
	'time',
];

/** Roles that own Enter themselves (choose an item, open a menu). */
const OWN_ENTER_ROLES = [
	'combobox',
	'listbox',
	'option',
	'menu',
	'menuitem',
	'tree',
	'grid',
];

/**
 * Decide what a plain Enter on `target` does.
 *
 * @param target The element that has focus.
 * @return `'ok'`, `'toggle'` or null (leave Enter to the element).
 */
export function enterAction(target: EventTarget | null): EnterAction {
	if (!(target instanceof HTMLElement)) {
		return null;
	}
	if (target.isContentEditable) {
		return null;
	}
	const role = target.getAttribute('role');
	if (
		(role && OWN_ENTER_ROLES.includes(role)) ||
		'true' === target.getAttribute('aria-expanded') ||
		null !== target.closest('[role="listbox"],[role="menu"]')
	) {
		return null;
	}
	if (target instanceof HTMLInputElement) {
		const type = target.type.toLowerCase();
		if ('checkbox' === type) {
			return target.disabled ? null : 'toggle';
		}
		return TEXT_INPUTS.includes(type) ? 'ok' : null;
	}
	return null;
}
