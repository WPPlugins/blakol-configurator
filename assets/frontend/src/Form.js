/**
 * The controller for one FORM on the page, one per `.blakol-cfw-form-root`.
 *
 * It holds the values (`fieldKey → value`), validates them, decides whether
 * the cart form may submit, and announces when the FORM is ready. It renders
 * nothing; the display modes own the DOM. The values reach add-to-cart as
 * JSON in a hidden input, adopted with `attachHiddenInput()`.
 */

import { Events, dispatch } from './EventBus';
import { label } from './labels';
import { readNativeVerdict } from './requiredGuard';

/**
 * Whether a value counts as empty for required-field validation: `null`,
 * `undefined`, `false`, a blank string, or an array or object whose every
 * entry is empty.
 *
 * The check recurses because composite fields (address, date range, data
 * table) write their full shape as soon as they render. Matches PHP
 * `AbstractFieldType::value_is_empty()`. The `is_empty` condition operator has
 * its own shallow check, shared with its PHP counterpart.
 *
 * @param {unknown} value Candidate value.
 * @return {boolean} `true` when the value counts as empty.
 */
export function isEmpty(value) {
	if (value === null || value === undefined) {
		return true;
	}
	// An untouched checkbox holds its `false` default. `0` is an answer, so
	// it is not empty.
	if (value === false) {
		return true;
	}
	if (typeof value === 'string' && value.trim() === '') {
		return true;
	}
	if (Array.isArray(value)) {
		return value.every(isEmpty);
	}
	if (typeof value === 'object') {
		return Object.keys(value).every((k) => isEmpty(value[k]));
	}
	return false;
}

/**
 * Whether two field values are the same answer. Scalars compare directly;
 * arrays and objects compare by their JSON form, which is enough to tell
 * whether a value changed.
 *
 * @param {unknown} a First value.
 * @param {unknown} b Second value.
 * @return {boolean} `true` when they represent the same answer.
 */
function sameValue(a, b) {
	if (a === b) {
		return true;
	}
	if (
		a === null ||
		b === null ||
		typeof a !== 'object' ||
		typeof b !== 'object'
	) {
		return false;
	}
	try {
		return JSON.stringify(a) === JSON.stringify(b);
	} catch (e) {
		return false;
	}
}

export class Form {
	/**
	 * @param {Object}      payload     Compiled-JSON payload for this FORM
	 *                                  (one entry from `window.blakolCfwBoot.forms`).
	 * @param {HTMLElement} rootElement The `.blakol-cfw-form-root` DOM node
	 *                                  the mode renderer mounts into.
	 */
	constructor(payload, rootElement) {
		this.payload = payload || {};
		this.rootElement = rootElement;
		this.formId = Number(this.payload.id) || 0;
		this.productId = Number(this.payload.productId) || 0;
		this.uuid = String(this.payload.uuid || '');

		/**
		 * Field templates resolved on the server for this FORM's field types
		 * (`type → {{placeholder}} HTML`). `buildShell` uses a type's template
		 * when present and the built-in markup otherwise.
		 *
		 * @type {Record<string, string>}
		 */
		this.fieldTemplates =
			this.payload.fieldTemplates &&
			typeof this.payload.fieldTemplates === 'object'
				? this.payload.fieldTemplates
				: {};

		const fields = Array.isArray(this.payload.fields)
			? this.payload.fields
			: [];

		/** @type {Array<Object>} */
		this.fields = fields;

		/** @type {Record<string, Object>} */
		this.fieldsByKey = Object.create(null);
		this.fields.forEach((field) => {
			if (field && typeof field.key === 'string') {
				this.fieldsByKey[field.key] = field;
			}
		});

		/** @type {Record<string, unknown>} */
		this.values = this.buildInitialState();

		/**
		 * The values before the shopper touched anything: defaults plus any
		 * restored values (edit from cart, saved configuration).
		 * `hasProgress()` compares against this.
		 *
		 * @type {Record<string, unknown>}
		 */
		this.initialValues = { ...this.values };

		/** @type {HTMLInputElement | null} */
		this.hiddenInput = null;

		/**
		 * Field keys hidden by conditional logic, set by `ConditionalLogic`
		 * through `setHiddenFieldKeys()`. `validate()` skips them.
		 *
		 * @type {Set<string>}
		 */
		this.hiddenFieldKeys = new Set();

		/**
		 * Field keys in routed branches the customer is not in, set by
		 * `RoutedMode` through `setInactiveBranchFieldKeys()`. Kept apart from
		 * `hiddenFieldKeys`; `validate()` skips both, so a required field in
		 * an unchosen branch does not block Add to cart.
		 *
		 * @type {Set<string>}
		 */
		this.inactiveBranchFieldKeys = new Set();

		/**
		 * Callbacks run when the inactive-branch set changes; see
		 * `onActiveSetChange()`.
		 *
		 * @type {Array<Function>}
		 */
		this.activeSetListeners = [];

		/**
		 * The step wizard of this FORM, or null. Set by `MultistepMode` so
		 * fields such as Summary can list the steps in order.
		 *
		 * @type {import('./Multistep').default|null}
		 */
		this.stepController = null;

		/**
		 * Extra rules field renderers register for their own field, keyed by
		 * field key, such as a data table's required cells. A rule returns a
		 * message (or a list of them) when the value is invalid, and anything
		 * falsy otherwise. `validate()` runs them after the required check,
		 * for visible, active fields only.
		 *
		 * @type {Record<string, (value: unknown) => (string|string[]|null)>}
		 */
		this.fieldValidators = Object.create(null);
	}

	/**
	 * Starting values: each field's default, then any values restored from
	 * the payload (edit from cart, saved configuration).
	 *
	 * @return {Record<string, unknown>} Initial values keyed by field key.
	 */
	buildInitialState() {
		const initial = Object.create(null);

		this.fields.forEach((field) => {
			if (!field || typeof field.key !== 'string') {
				return;
			}
			const cfg =
				field.config && typeof field.config === 'object'
					? field.config
					: {};
			initial[field.key] = 'default' in cfg ? cfg.default : '';
		});

		const rehydrated =
			this.payload.values && typeof this.payload.values === 'object'
				? this.payload.values
				: {};

		Object.keys(rehydrated).forEach((key) => {
			initial[key] = rehydrated[key];
		});

		return initial;
	}

	/**
	 * Update one field's value and broadcast the change.
	 *
	 * @param {string}  fieldKey Developer-facing field key.
	 * @param {unknown} value    New value (type depends on field type).
	 */
	setValue(fieldKey, value) {
		const previousValue = this.values[fieldKey];
		this.values[fieldKey] = value;
		this.syncHiddenInput();

		dispatch(Events.FIELD_CHANGE, {
			formId: this.formId,
			fieldKey,
			value,
			previousValue,
			field: this.fieldsByKey[fieldKey] || null,
		});
	}

	/**
	 * Return the current value of one field.
	 *
	 * @param {string} fieldKey Field key.
	 * @return {unknown} The current value, or `undefined` for unknown keys.
	 */
	getValue(fieldKey) {
		return this.values[fieldKey];
	}

	/**
	 * Return a shallow copy of every field's current value.
	 *
	 * @return {Record<string, unknown>} Copy of the state map.
	 */
	getValues() {
		return { ...this.values };
	}

	/**
	 * Whether the shopper has started configuring: any visible, active field
	 * holds a non-empty answer that differs from its starting value.
	 *
	 * Change events alone prove nothing, since some field types write their
	 * value on mount. The display modes use this to switch the trigger button
	 * to its "continue" label.
	 *
	 * @return {boolean} `true` when there is progress worth returning to.
	 */
	hasProgress() {
		return this.fields.some((field) => {
			if (!field || typeof field.key !== 'string') {
				return false;
			}
			if (
				this.hiddenFieldKeys.has(field.key) ||
				this.inactiveBranchFieldKeys.has(field.key)
			) {
				return false;
			}
			const value = this.values[field.key];
			if (isEmpty(value)) {
				return false;
			}
			return !sameValue(value, this.initialValues[field.key]);
		});
	}

	/**
	 * Validate every field. Fields the shopper cannot fill (hidden, or in an
	 * inactive branch) are skipped.
	 *
	 * @return {Array<{ fieldKey: string, message: string }>} Empty when valid.
	 */
	validate() {
		const errors = [];

		this.fields.forEach((field) => {
			errors.push(...this.validateField(field));
		});

		return errors;
	}

	/**
	 * Validate one field: the required check, then the field's own rule or
	 * the browser's verdict on its controls. A hidden or inactive-branch field
	 * gives no errors.
	 *
	 * `Multistep.validateStepAt()` uses it too, so "Next" applies the same
	 * rules as Add to cart. Each error carries `fieldLabel`, so the
	 * notification can name the field.
	 *
	 * @param {Object} field Compiled field payload.
	 * @return {Array<{ fieldKey: string, fieldLabel: string, message: string }>} Empty when valid.
	 */
	validateField(field) {
		if (!field || typeof field.key !== 'string') {
			return [];
		}
		if (this.hiddenFieldKeys.has(field.key)) {
			return [];
		}
		// A field in a branch the customer is not in cannot be filled.
		if (this.inactiveBranchFieldKeys.has(field.key)) {
			return [];
		}

		const value = this.values[field.key];
		const fieldLabel = typeof field.label === 'string' ? field.label : '';

		if (field.isRequired && isEmpty(value)) {
			return [
				{
					fieldKey: field.key,
					fieldLabel,
					kind: 'required',
					message: fieldLabel
						? label(
								'field_required_named',
								'%s is required.'
							).replace('%s', fieldLabel)
						: label('field_required', 'This field is required.'),
				},
			];
		}

		const rule = this.fieldValidators[field.key];
		if (typeof rule !== 'function') {
			// Without a rule of its own, a field is judged by the constraints
			// on its controls.
			return this.nativeIssues(field, fieldLabel);
		}

		let result = null;
		try {
			result = rule(value);
		} catch (e) {
			// A throwing rule must not break Add to cart; the server validates
			// the field anyway.
			return [];
		}

		// A plain string means a wrong value; `{ message, missing: true }`
		// means a required part left blank, such as an empty required cell.
		const messages = Array.isArray(result) ? result : [result];
		return messages
			.map((m) =>
				m && typeof m === 'object'
					? { message: m.message, missing: true === m.missing }
					: { message: m, missing: false }
			)
			.filter((m) => typeof m.message === 'string' && m.message !== '')
			.map((m) => ({
				fieldKey: field.key,
				fieldLabel,
				kind: m.missing ? 'required' : 'invalid',
				message: m.message,
			}));
	}

	/**
	 * Errors the browser reports for a field's controls: a number outside its
	 * min, max or step, a malformed email, a date out of range, text over its
	 * maxlength.
	 *
	 * A FORM in a modal never reaches native form validation, so this reads
	 * each control's verdict, whose `validationMessage` is already translated.
	 * `valueMissing` is ignored: requiredness comes from the field config,
	 * because the modal strips the `required` attribute. Used only for fields
	 * without a registered rule.
	 *
	 * @param {Object} field      Compiled field payload.
	 * @param {string} fieldLabel The field's name, for the message.
	 * @return {Array<{ fieldKey: string, fieldLabel: string, message: string }>} Empty when valid.
	 */
	nativeIssues(field, fieldLabel) {
		const root = this.rootElement;
		if (!root || typeof root.querySelector !== 'function') {
			return [];
		}
		const wrapper = root.querySelector(
			'[data-field-key="' + String(field.key).replace(/"/g, '\\"') + '"]'
		);
		if (!wrapper) {
			return []; // Not rendered (a step that never mounted), so not fillable.
		}

		const out = [];
		wrapper
			.querySelectorAll('input, select, textarea')
			.forEach((control) => {
				// A Section renders its children inside its own wrapper; keep
				// only controls this field owns, or errors are reported twice.
				if (
					typeof control.closest === 'function' &&
					control.closest('[data-field-key]') !== wrapper
				) {
					return;
				}
				if (
					control.disabled ||
					control.type === 'hidden' ||
					typeof control.checkValidity !== 'function'
				) {
					return;
				}
				// Controls on a step the shopper has left are read-only, which
				// hides their errors; `readNativeVerdict` checks past that.
				const message = readNativeVerdict(control, (c) =>
					c.checkValidity() || c.validity.valueMissing
						? null
						: c.validationMessage
				);
				if (message === null) {
					return;
				}
				out.push({
					fieldKey: field.key,
					fieldLabel,
					kind: 'invalid',
					message: fieldLabel ? `${fieldLabel}: ${message}` : message,
				});
			});
		return out;
	}

	/**
	 * Install or replace the extra rule for one field; see `fieldValidators`.
	 *
	 * The rule returns a message, a `{ message, missing }` object (`missing`
	 * for a required part left blank), a list of either, or null.
	 *
	 * @param {string}                                         fieldKey Field key.
	 * @param {(value: unknown) => (string|Object|Array|null)} rule     The rule.
	 */
	registerFieldValidator(fieldKey, rule) {
		if (typeof fieldKey === 'string' && typeof rule === 'function') {
			this.fieldValidators[fieldKey] = rule;
		}
	}

	/**
	 * Replace the hidden field keys. Called by `ConditionalLogic.evaluate()`.
	 *
	 * @param {Set<string>} keys Field keys currently hidden by conditions.
	 */
	setHiddenFieldKeys(keys) {
		this.hiddenFieldKeys = keys instanceof Set ? keys : new Set();
	}

	/**
	 * Replace the inactive-branch field keys. Called by `RoutedMode` on mount
	 * and whenever the route changes; listeners run only on a real change.
	 *
	 * @param {Set<string>} keys Field keys in branches the customer is not in.
	 */
	setInactiveBranchFieldKeys(keys) {
		const next = keys instanceof Set ? keys : new Set();
		const prev = this.inactiveBranchFieldKeys;
		this.inactiveBranchFieldKeys = next;
		const same =
			prev.size === next.size &&
			Array.from(next).every((key) => prev.has(key));
		if (!same) {
			this.activeSetListeners.slice().forEach((listener) => listener());
		}
	}

	/**
	 * Run `listener` whenever the inactive-branch set changes.
	 *
	 * The price needs it: the wizard updates the set in its own
	 * `field:change` handler, which runs after the pricing engine's, so the
	 * price must be recomputed from here rather than from that event.
	 *
	 * @param {Function} listener Called with no arguments.
	 * @return {Function} Call it to stop listening.
	 */
	onActiveSetChange(listener) {
		this.activeSetListeners.push(listener);
		return () => {
			this.activeSetListeners = this.activeSetListeners.filter(
				(fn) => fn !== listener
			);
		};
	}

	/**
	 * Validate, then dispatch `form:submit` or `form:error`. The return value
	 * tells the cart submit handler whether to let the submission through.
	 *
	 * @return {boolean} `true` when no validation errors; `false` otherwise.
	 */
	submit() {
		const errors = this.validate();
		if (errors.length > 0) {
			dispatch(Events.FORM_ERROR, {
				formId: this.formId,
				errors,
			});
			return false;
		}

		dispatch(Events.FORM_SUBMIT, {
			formId: this.formId,
			values: this.getValues(),
		});
		return true;
	}

	/**
	 * Adopt the hidden input that carries the values as JSON. The display
	 * mode places it in the cart form; this keeps its value in sync.
	 *
	 * @param {HTMLInputElement} input The hidden `<input>` to track.
	 */
	attachHiddenInput(input) {
		this.hiddenInput = input;
		this.syncHiddenInput();
	}

	/**
	 * Write the values as JSON to the hidden input, if one is attached.
	 */
	syncHiddenInput() {
		if (this.hiddenInput) {
			this.hiddenInput.value = JSON.stringify(this.values);
		}
	}

	/**
	 * Dispatch `blakol-cfw:form:ready`, once the display mode has mounted the
	 * FORM. From then on the FORM is in the DOM and its values can be read.
	 */
	notifyReady() {
		dispatch(Events.FORM_READY, {
			formId: this.formId,
			productId: this.productId,
			element: this.rootElement,
		});
	}
}

export default Form;
