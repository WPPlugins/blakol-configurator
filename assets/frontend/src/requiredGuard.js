/**
 * Turns the browser's own validation off for controls the shopper cannot
 * reach, and back on when they can.
 *
 * The browser validates before it fires `submit`, so one hidden control it
 * finds invalid blocks the cart submit with no message to the shopper, only
 * "An invalid form control … is not focusable" in the console. That covers
 * more than empty required fields: a number above its maximum, an email
 * without "@", a date out of range or text against a pattern does the same.
 * So an unreachable control:
 *
 *   - loses `required` (remembered), so an empty one is not "missing";
 *   - becomes read-only (remembered) if it accepts `readonly`. The browser
 *     skips read-only boxes, while their value and events stay the same.
 *     Checkboxes, radios, files and dropdowns cannot be read-only, and can
 *     only be invalid by being empty.
 *
 * Validation is not weakened. `Form.validateField()` checks requiredness from
 * the payload's `isRequired` and reads the browser's verdict through
 * {@link readNativeVerdict}; it skips only fields hidden by conditions or in a
 * branch the shopper did not take, and the server checks again. A bad value
 * on a step the shopper left is still reported, by name.
 *
 * Reachable fields in embedded mode keep their native checks, since they sit
 * in normal page flow where the browser's own message works well.
 *
 * The modal modes drop `required` for their whole host on mount through
 * {@link disableNativeRequired}, and `restoreRequired()` never puts it back
 * inside such a host. Read-only still toggles there, and
 * `Form.nativeIssues()` reads the limits.
 */

/** Marks a control whose `required` we removed and intend to give back. */
const SUSPENDED = 'data-cfw-required-suspended';

/** Marks a control we made read-only so the browser skips its checks. */
const BARRED = 'data-cfw-native-barred';

/** Marks a subtree that has opted out of native `required` for good. */
const NATIVE_OFF = 'data-cfw-native-required';

/**
 * The `<input>` types that accept `readonly`, which are also the ones that
 * can be invalid in ways other than "missing".
 */
const READONLY_TYPES = [
	'text',
	'search',
	'url',
	'tel',
	'email',
	'password',
	'date',
	'month',
	'week',
	'time',
	'datetime-local',
	'number',
];

/**
 * What puts a control out of reach: a field wrapper hidden by its rule
 * (`ConditionalLogic.applyVisibility()`) or a wizard step not on screen
 * (`Multistep.showStep()`).
 *
 * Not any `aria-hidden` ancestor: a closed modal's overlay is one, and nothing
 * restores the controls when it opens, so a field shown while it was closed
 * would stay read-only.
 */
const OUT_OF_REACH =
	'.blakol-cfw-form__field--hidden, .blakol-cfw-step[aria-hidden="true"]';

/**
 * Whether `readonly` applies to this control.
 *
 * @param {Element} el Control.
 * @return {boolean} True for a textarea or a text-like input.
 */
function takesReadonly(el) {
	if (el.tagName === 'TEXTAREA') {
		return true;
	}
	return el.tagName === 'INPUT' && READONLY_TYPES.indexOf(el.type) !== -1;
}

/**
 * Take the browser's checks off every control in `scope`, remembering what
 * changed. `aria-required` stays, because the field is unreachable, not
 * optional.
 *
 * A control that is already read-only is left alone, whether this module or
 * the page made it so.
 *
 * @param {Element} scope Subtree going out of reach.
 * @return {void}
 */
export function suspendRequired(scope) {
	if (!scope || typeof scope.querySelectorAll !== 'function') {
		return;
	}
	scope.querySelectorAll('[required]').forEach((el) => {
		el.removeAttribute('required');
		el.setAttribute(SUSPENDED, '');
		el.setAttribute('aria-required', 'true');
	});
	scope.querySelectorAll('input, textarea').forEach((el) => {
		if (!takesReadonly(el) || el.readOnly) {
			return;
		}
		el.readOnly = true;
		el.setAttribute(BARRED, '');
	});
}

/**
 * Give back what this module took from the controls in `scope`, but only to
 * controls that are now within reach: a step coming on screen may still hold
 * a field its rule hides.
 *
 * A control still out of reach keeps its marker for a later restore. Inside a
 * modal host `required` is cleared for good instead.
 *
 * Call this after the subtree has been made reachable (no `aria-hidden`,
 * hidden class or `display:none`).
 *
 * @param {Element} scope Subtree coming back into reach.
 * @return {void}
 */
export function restoreRequired(scope) {
	if (!scope || typeof scope.querySelectorAll !== 'function') {
		return;
	}
	scope.querySelectorAll(`[${SUSPENDED}]`).forEach((el) => {
		if (el.closest(`[${NATIVE_OFF}="off"]`)) {
			el.removeAttribute(SUSPENDED);
			return;
		}
		if (el.closest('[aria-hidden="true"]')) {
			return;
		}
		el.removeAttribute(SUSPENDED);
		el.required = true;
	});
	scope.querySelectorAll(`[${BARRED}]`).forEach((el) => {
		if (el.closest(OUT_OF_REACH)) {
			return;
		}
		el.removeAttribute(BARRED);
		el.readOnly = false;
	});
}

/**
 * Read the browser's verdict on a control even while this module has made it
 * read-only, since a read-only box reports no problems. The flag is lifted
 * only while `read` runs.
 *
 * @param {Element}              control The control.
 * @param {function(Element): *} read    Reads the verdict.
 * @return {*} Whatever `read` returned.
 */
export function readNativeVerdict(control, read) {
	if (!control || !control.hasAttribute(BARRED)) {
		return read(control);
	}
	control.readOnly = false;
	try {
		return read(control);
	} finally {
		control.readOnly = true;
	}
}

/**
 * Drop native `required` across a whole host and keep it off. Used by the
 * modal modes, whose fields are not in page flow.
 *
 * @param {Element} scope The mode's field host.
 * @return {void}
 */
export function disableNativeRequired(scope) {
	if (!scope || typeof scope.querySelectorAll !== 'function') {
		return;
	}
	scope.setAttribute(NATIVE_OFF, 'off');
	scope.querySelectorAll('[required]').forEach((el) => {
		el.removeAttribute('required');
		el.setAttribute('aria-required', 'true');
	});
	// Anything suspended before the modal took over must not come back.
	scope.querySelectorAll(`[${SUSPENDED}]`).forEach((el) => {
		el.removeAttribute(SUSPENDED);
	});
}
