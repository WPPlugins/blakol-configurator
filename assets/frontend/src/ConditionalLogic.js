/**
 * Storefront conditional logic, the browser counterpart of
 * `src/ConditionalLogic/Engine.php`. Both must give the same result for the
 * same input.
 *
 * One controller per FORM. On every field change it re-evaluates each field's
 * visibility, updates the DOM and dispatches `blakol-cfw:conditions:evaluated`.
 *
 * A rule is a single `{ field, operator, value }` reading a FORM field, with
 * one of the operators below or one another bundle registers
 * ({@link registerOperator}). As on the server, everything this engine cannot
 * answer passes, so a stored rule never hides a field it cannot judge: an
 * operator nobody registered, a `{ logic, rules }` group with no group
 * evaluator ({@link setGroupEvaluator}), and a `__…__` source with no
 * resolver ({@link setSourceResolver}).
 */

import { contextFor } from './bootContext';
import { Events, dispatch } from './EventBus';
import { restoreRequired, suspendRequired } from './requiredGuard';

/**
 * Operator id → `(fieldValue, expectedValue, context) => boolean`. The five
 * built-in operators are registered further down, before `evaluateLeaf()`.
 *
 * @type {Record<string, Function>}
 */
const operators = {};

/**
 * `(group, values, context, evaluate) => boolean|null` for a rule group;
 * `null` (or none set) lets the group pass. `evaluate` is
 * {@link evaluateConditionTree}, for the group's single rules.
 *
 * @type {Function|null}
 */
let groupEvaluator = null;

/**
 * `(source, context) => { value }|null` for a `__…__` source; `null` (or none
 * set) lets the rule pass.
 *
 * @type {Function|null}
 */
let sourceResolver = null;

/**
 * Add a condition operator. It must match the server's operator of the same
 * id, or the product page and the cart disagree.
 *
 * @param {string}   id Operator id.
 * @param {Function} fn `(fieldValue, expectedValue, context) => boolean`.
 */
export function registerOperator(id, fn) {
	if (typeof id === 'string' && '' !== id && typeof fn === 'function') {
		operators[id] = fn;
	}
}

/**
 * Set the evaluator for rule groups (the server's
 * `blakol_cfw_evaluate_condition_group`).
 *
 * @param {Function|null} fn `(group, values, context, evaluate) => boolean|null`.
 */
export function setGroupEvaluator(fn) {
	groupEvaluator = typeof fn === 'function' ? fn : null;
}

/**
 * Set the resolver for `__…__` sources (the server's
 * `blakol_cfw_condition_source`).
 *
 * @param {Function|null} fn `(source, context) => { value }|null`.
 */
export function setSourceResolver(fn) {
	sourceResolver = typeof fn === 'function' ? fn : null;
}

/**
 * Whether a rule's source is a `__…__` key rather than a FORM field. Matches
 * `Engine::is_extension_source()`.
 *
 * @param {string} source Leaf source key.
 * @return {boolean} True for `__…__`.
 */
function isExtensionSource(source) {
	return (
		source.length > 4 &&
		source.indexOf('__') === 0 &&
		source.slice(-2) === '__'
	);
}

/**
 * Treat null, undefined, false, a blank string and an empty array as empty.
 * Matches PHP `EmptyOperator::is_empty()`.
 *
 * @param {unknown} value Candidate value.
 * @return {boolean} `true` when the value is empty.
 */
function isEmpty(value) {
	if (value === null || value === undefined) {
		return true;
	}
	// An untouched checkbox holds `false` here, while the server sees `''`;
	// both count as empty. `0` is an answer, so it does not.
	if (value === false) {
		return true;
	}
	if (typeof value === 'string' && value.trim() === '') {
		return true;
	}
	if (Array.isArray(value) && value.length === 0) {
		return true;
	}
	return false;
}

/**
 * Normalise a value to a string, matching PHP `AbstractOperator::to_string()`.
 *
 * @param {unknown} value Any scalar / null / array.
 * @return {string} Stringified form, never null.
 */
export function toComparable(value) {
	if (value === null || value === undefined) {
		return '';
	}
	if (typeof value === 'boolean') {
		return value ? '1' : '';
	}
	if (Array.isArray(value)) {
		return '';
	}
	return String(value);
}

/**
 * Normalize an attribute value to a slug, exactly as the server does. Used for the chosen
 * variation attributes and for the values stored in conditions, so both
 * compare in the same form.
 *
 * Non-ASCII characters are removed rather than transliterated, so PHP and JS
 * agree on every input. WooCommerce term slugs pass through unchanged.
 *
 * @param {unknown} value Raw attribute value (term slug or typed label).
 * @return {string} Canonical slug: lowercased, `[a-z0-9_-]`, dash-joined.
 */
export function attrSlug(value) {
	let s = String(
		value === null || value === undefined ? '' : value
	).toLowerCase();
	s = s.replace(/\./g, '-'); // dots → dash (as sanitize_title does)
	s = s.replace(/[^a-z0-9 _-]/g, ''); // strip everything else (incl. non-ASCII)
	s = s.replace(/\s+/g, '-'); // whitespace runs → dash
	s = s.replace(/-+/g, '-'); // collapse repeats
	return s.replace(/^-+|-+$/g, ''); // trim leading/trailing dashes
}

// The built-in operators. Each matches its PHP operator class.
registerOperator('equals', (fieldValue, expectedValue) => {
	return toComparable(fieldValue) === toComparable(expectedValue);
});
registerOperator('not_equals', (fieldValue, expectedValue) => {
	return toComparable(fieldValue) !== toComparable(expectedValue);
});
registerOperator('contains', (fieldValue, expectedValue) => {
	const needle = toComparable(expectedValue);
	if (needle === '') {
		return true;
	}
	if (Array.isArray(fieldValue)) {
		return fieldValue.some((entry) => toComparable(entry) === needle);
	}
	return toComparable(fieldValue).indexOf(needle) !== -1;
});
registerOperator('is_empty', (fieldValue) => isEmpty(fieldValue));
registerOperator('is_not_empty', (fieldValue) => !isEmpty(fieldValue));

/**
 * Evaluate one single rule. Matches `Engine::eval_leaf()`: an operator nobody
 * registered passes, and so does a `__…__` source nobody resolves.
 *
 * @param {Object}                  rule    `{ field, operator, value }`.
 * @param {Record<string, unknown>} values  Form values.
 * @param {Record<string, unknown>} context Boot context.
 * @return {boolean} True when the rule passes.
 */
function evaluateLeaf(rule, values, context) {
	const operator = operators[rule.operator];
	if (typeof operator !== 'function') {
		return true;
	}
	const source = String(rule.field);
	if (!isExtensionSource(source)) {
		return operator(values[source], rule.value, context);
	}
	const resolved = sourceResolver ? sourceResolver(source, context) : null;
	if (!resolved || typeof resolved !== 'object' || !('value' in resolved)) {
		return true;
	}
	return operator(resolved.value, rule.value, context);
}

/**
 * Evaluate a condition tree (a single rule or a group) against the values and
 * context. Matches PHP `Engine::evaluate()`.
 *
 * Exported so step branching uses the same engine. A missing or invalid rule
 * passes, and so does a group nobody evaluates.
 *
 * @param {Object|null}             raw     Condition tree, or null.
 * @param {Record<string, unknown>} values  Current values map.
 * @param {Record<string, unknown>} context Boot context.
 * @return {boolean} True when the condition passes.
 */
export function evaluateConditionTree(raw, values, context) {
	if (!raw || typeof raw !== 'object') {
		return true;
	}

	if ('logic' in raw && 'rules' in raw) {
		const result = groupEvaluator
			? groupEvaluator(raw, values, context, evaluateConditionTree)
			: null;
		return typeof result === 'boolean' ? result : true;
	}

	if (!('field' in raw) || !('operator' in raw)) {
		return true;
	}
	return evaluateLeaf(raw, values, context);
}

/**
 * Whether a single field's own conditions pass.
 *
 * @param {Object}                  field   Compiled field payload.
 * @param {Record<string, unknown>} values  Current values map.
 * @param {Record<string, unknown>} context Boot context (special sources).
 * @return {boolean} True when the field should be visible.
 */
function isFieldVisible(field, values, context) {
	return evaluateConditionTree(field && field.conditions, values, context);
}

/**
 * The set of hidden field keys, with visibility cascading.
 *
 * A hidden field contributes no value, so a field whose rule reads a hidden
 * field hides too, and a hidden Section hides its children. Each pass
 * evaluates every field against the values of the fields still visible, until
 * the hidden set stops changing (at most field count + 1 passes).
 *
 * Must match PHP `Engine::visible_fields()`; both are tested against
 * `tools/unit-tests/cascade-vectors.json`.
 *
 * @param {Array}                   fields  Compiled fields (`{key, conditions, parentFieldId?, id?, type?}`).
 * @param {Record<string, unknown>} values  Raw field values.
 * @param {Record<string, unknown>} context Boot context (special sources).
 * @return {Set<string>} The hidden field keys.
 */
export function resolveHiddenFieldKeys(fields, values, context) {
	let effective = { ...values };
	let hiddenKeys = new Set();
	let prevKey = null;
	const maxPasses = fields.length + 1;

	for (let pass = 0; pass < maxPasses; pass += 1) {
		const hidden = new Set();
		// Ids of hidden Sections; their children hide with them. A Section
		// always comes before its children in the field list.
		const hiddenSectionIds = new Set();

		fields.forEach((field) => {
			let visible = isFieldVisible(field, effective, context);
			if (
				visible &&
				field.parentFieldId &&
				hiddenSectionIds.has(field.parentFieldId)
			) {
				visible = false;
			}
			if (!visible) {
				hidden.add(field.key);
				if (field.type === 'section' && field.id) {
					hiddenSectionIds.add(field.id);
				}
			}
		});

		const key = Array.from(hidden).sort().join(' ');
		hiddenKeys = hidden;
		if (key === prevKey) {
			break; // Stable — visibility unchanged from the previous pass.
		}
		prevKey = key;

		// Only visible fields contribute a value to the next pass.
		const visibleFieldKeys = new Set();
		fields.forEach((field) => {
			if (!hidden.has(field.key)) {
				visibleFieldKeys.add(field.key);
			}
		});
		effective = {};
		Object.keys(values).forEach((k) => {
			if (visibleFieldKeys.has(k)) {
				effective[k] = values[k];
			}
		});
	}

	return hiddenKeys;
}

/**
 * Read the selected variation id from WooCommerce's hidden `variation_id`
 * input. 0 when no valid variation is selected, including after "Clear".
 *
 * @param {HTMLElement} form The WC variations form.
 * @return {number} Variation id (0 = none).
 */
function readVariationId(form) {
	const input =
		form.querySelector('input.variation_id') ||
		form.querySelector('[name="variation_id"]');
	return input ? parseInt(input.value, 10) || 0 : 0;
}

/**
 * Read the shopper's chosen variation attributes from every
 * `[name^="attribute_"]` control, keyed by slug (`attribute_pa_color` →
 * `pa_color`), each value normalized with {@link attrSlug}.
 *
 * Reads what the shopper picked rather than the variation's own attributes,
 * so an "Any …" variation works, and the server reads the same posted
 * `attribute_*` values at add-to-cart.
 *
 * @param {HTMLElement} form The WC variations form.
 * @return {Record<string, string>} Map of attribute slug → canonical value.
 */
function readVariationAttributes(form) {
	const attrs = {};
	form.querySelectorAll('[name^="attribute_"]').forEach((el) => {
		// Skip unchecked radio/checkbox swatches — only the selected one counts.
		if ((el.type === 'radio' || el.type === 'checkbox') && !el.checked) {
			return;
		}
		const name = el.getAttribute('name') || '';
		const slug = name.slice('attribute_'.length);
		if (slug === '') {
			return;
		}
		attrs[slug] = attrSlug(el.value);
	});
	return attrs;
}

/**
 * Watch each WooCommerce `.variations_form` once and dispatch
 * `blakol-cfw:variation:change` with the selected variation id and attributes.
 *
 * WooCommerce's variation form fires only jQuery events, so this listens for
 * the native `change` and reads the hidden `variation_id` input on the next
 * frame, with a short timeout retry for variations matched over AJAX. A
 * dataset flag lets every FORM on the page share one watcher, which is never
 * removed.
 */
function ensureVariationWatcher() {
	if (typeof document === 'undefined') {
		return;
	}
	document.querySelectorAll('form.variations_form').forEach((form) => {
		if (form.dataset.cfwVariationWatched === '1') {
			return;
		}
		form.dataset.cfwVariationWatched = '1';

		let last = '';
		const emit = () => {
			const id = readVariationId(form);
			// Attributes count only once a full variation is selected; an
			// incomplete or cleared selection sends none.
			const attributes = id > 0 ? readVariationAttributes(form) : {};
			// Re-emit when the id or the attributes change; an "Any …"
			// variation keeps one id across several picks.
			const sig = id + '|' + JSON.stringify(attributes);
			if (sig === last) {
				return;
			}
			last = sig;
			dispatch(Events.VARIATION_CHANGE, { variationId: id, attributes });
		};

		form.addEventListener('change', () => {
			requestAnimationFrame(emit);
			setTimeout(emit, 250);
		});
		form.addEventListener('click', (event) => {
			const target = event.target;
			if (
				target &&
				target.classList &&
				target.classList.contains('reset_variations')
			) {
				requestAnimationFrame(emit);
			}
		});

		// Pick up a preselected variation (default attributes or an
		// ?attribute_… URL).
		requestAnimationFrame(emit);
	});
}

/**
 * Conditional logic controller for one FORM.
 */
export class ConditionalLogic {
	/**
	 * @param {import('./Form').Form} form Owning Form controller.
	 */
	constructor(form) {
		this.form = form;
		this.handleFieldChange = this.handleFieldChange.bind(this);
		this.handleVariationChange = this.handleVariationChange.bind(this);
		this.mounted = false;
		// A copy, so the live variation values stay with this controller and
		// never change the shared boot data.
		this.context = contextFor(form);
		/**
		 * The product's non-variation attributes as the server sent them.
		 * `handleVariationChange` rebuilds `context.attributes` from this base
		 * on every selection.
		 *
		 * @type {Record<string, string>}
		 */
		this.staticAttributes =
			this.context.attributes &&
			typeof this.context.attributes === 'object'
				? { ...this.context.attributes }
				: {};
	}

	/**
	 * Start listening for field and variation changes and run a first
	 * evaluation. A second call does nothing.
	 */
	mount() {
		if (this.mounted) {
			return;
		}
		this.mounted = true;

		document.addEventListener(Events.FIELD_CHANGE, this.handleFieldChange);
		document.addEventListener(
			Events.VARIATION_CHANGE,
			this.handleVariationChange
		);
		ensureVariationWatcher();

		this.evaluate();
	}

	/**
	 * Stop listening.
	 */
	unmount() {
		if (!this.mounted) {
			return;
		}
		this.mounted = false;
		document.removeEventListener(
			Events.FIELD_CHANGE,
			this.handleFieldChange
		);
		document.removeEventListener(
			Events.VARIATION_CHANGE,
			this.handleVariationChange
		);
	}

	/**
	 * Handler for `blakol-cfw:field:change`. Ignores events from other FORMs
	 * on the page.
	 *
	 * @param {CustomEvent} event Bus event.
	 */
	handleFieldChange(event) {
		if (
			!event ||
			!event.detail ||
			event.detail.formId !== this.form.formId
		) {
			return;
		}
		this.evaluate();
	}

	/**
	 * Handler for `blakol-cfw:variation:change`. The variation belongs to the
	 * page, so every FORM re-evaluates, with no FORM id filter.
	 *
	 * @param {CustomEvent} event Bus event ({ variationId }).
	 */
	handleVariationChange(event) {
		if (!event || !event.detail) {
			return;
		}
		this.context.variation_id = Number(event.detail.variationId) || 0;
		// The chosen attributes are merged over the product's fixed ones, not
		// replacing them; the selection wins, as in
		// `CartIntegration::condition_context()`.
		const picked =
			event.detail.attributes &&
			typeof event.detail.attributes === 'object'
				? event.detail.attributes
				: {};
		this.context.attributes = { ...this.staticAttributes, ...picked };
		this.evaluate();
	}

	/**
	 * Re-evaluate every field's visibility, update the DOM and the FORM's
	 * hidden set, and dispatch `conditions:evaluated`.
	 */
	evaluate() {
		const rawValues = this.form.getValues();
		const fields = this.form.fields.filter(
			(field) => field && typeof field.key === 'string'
		);

		// Must agree with PHP Engine::visible_fields(), or the page and the
		// cart total differ.
		const hiddenKeys = resolveHiddenFieldKeys(
			fields,
			rawValues,
			this.context
		);

		// `revealedFields` lists fields this call just revealed, so a view such
		// as the modal can scroll to them.
		const visibleFields = [];
		const requiredFields = [];
		const revealedFields = [];
		fields.forEach((field) => {
			const visible = !hiddenKeys.has(field.key);
			if (this.applyVisibility(field, visible)) {
				revealedFields.push(field.key);
			}
			if (visible) {
				visibleFields.push(field.key);
				if (field.isRequired) {
					requiredFields.push(field.key);
				}
			}
		});

		this.form.setHiddenFieldKeys(hiddenKeys);

		dispatch(Events.CONDITIONS_EVALUATED, {
			formId: this.form.formId,
			visibleFields,
			requiredFields,
			revealedFields,
		});
	}

	/**
	 * Show or hide a field's wrapper, found by `data-field-key`. Does nothing
	 * when the wrapper is not rendered.
	 *
	 * @param {Object}  field   Field payload.
	 * @param {boolean} visible Whether the field should be visible.
	 * @return {boolean} True when this call revealed a hidden field.
	 */
	applyVisibility(field, visible) {
		const wrapper = this.form.rootElement
			? this.form.rootElement.querySelector(
					`[data-field-key="${cssEscape(field.key)}"]`
				)
			: null;

		if (!wrapper) {
			return false;
		}

		const wasHidden = wrapper.classList.contains(
			'blakol-cfw-form__field--hidden'
		);

		if (visible) {
			wrapper.classList.remove('blakol-cfw-form__field--hidden');
			wrapper.removeAttribute('aria-hidden');
			wrapper.style.display = '';
			// Only after the wrapper is shown: `restoreRequired` skips
			// anything still inside a hidden subtree.
			restoreRequired(wrapper);
		} else {
			wrapper.classList.add('blakol-cfw-form__field--hidden');
			wrapper.setAttribute('aria-hidden', 'true');
			wrapper.style.display = 'none';
			// A hidden control with native `required` would block the cart
			// submit before our own listener runs.
			suspendRequired(wrapper);
		}

		return visible && wasHidden;
	}
}

/**
 * CSS.escape with a fallback, since field keys are not guaranteed to be slugs.
 *
 * @param {string} value Field key.
 * @return {string} CSS-safe selector segment.
 */
function cssEscape(value) {
	if (typeof window !== 'undefined' && window.CSS && window.CSS.escape) {
		return window.CSS.escape(value);
	}
	return String(value).replace(/[^a-zA-Z0-9_-]/g, (ch) => `\\${ch}`);
}

export default ConditionalLogic;
