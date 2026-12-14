/**
 * Interactive renderer for the `checkbox` field type (single boolean).
 *
 * Mirror of `src/FieldTypes/Free/CheckboxField.php`. The stored value
 * is the canonical `'1'` (checked) / `''` (unchecked) so it round-trips
 * identically through the PHP `sanitize()`.
 */

import { register } from './registry';
import { appendHelp, buildShell } from './shell';

/**
 * Loose truthiness matching the PHP `is_truthy()`.
 *
 * @param {unknown} value Candidate value.
 * @return {boolean} Whether it represents "checked".
 */
function isTruthy(value) {
	if (typeof value === 'boolean') {
		return value;
	}
	if (typeof value === 'number') {
		return value !== 0;
	}
	if (typeof value === 'string') {
		return ['1', 'on', 'true', 'yes'].includes(value.trim().toLowerCase());
	}
	return false;
}

register('checkbox', (field, form, container) => {
	const { wrapper, inputId, helpId, inputSlot } = buildShell(field, form);

	const config =
		field.config && typeof field.config === 'object' ? field.config : {};
	const checkboxLabel =
		config.checkbox_label !== undefined
			? String(config.checkbox_label)
			: '';

	const label = document.createElement('label');
	label.className = 'blakol-cfw-form__checkbox';

	const input = document.createElement('input');
	input.type = 'checkbox';
	input.id = inputId;
	input.name = `blakol_cfw_field[${field.key}]`;
	input.value = '1';
	if (field.isRequired) {
		input.required = true;
	}
	if (helpId) {
		input.setAttribute('aria-describedby', helpId);
	}
	if (isTruthy(form.getValue(field.key))) {
		input.checked = true;
	}

	input.addEventListener('change', () => {
		form.setValue(field.key, input.checked ? '1' : '');
	});

	// Text beside the box: `checkbox_label` when set (for wording that
	// differs from the label, e.g. "Yes, wrap this order"), otherwise the
	// field's own label.
	const borrowsFieldLabel = '' === checkboxLabel && !!field.label;
	const besideBox = '' !== checkboxLabel ? checkboxLabel : field.label || '';

	label.appendChild(input);

	if ('' !== besideBox) {
		const text = document.createElement('span');
		text.textContent = besideBox;
		// A borrowed label already names the input, so hide this copy from
		// screen readers to avoid announcing it twice.
		if (borrowsFieldLabel) {
			text.setAttribute('aria-hidden', 'true');
		}
		label.appendChild(text);
	}

	// The label above would repeat the text beside the box. Hide it visually
	// but keep it, since its `for=` is what names the input.
	if (borrowsFieldLabel) {
		const shellLabel = wrapper.querySelector('[data-blakol-cfw-label]');
		if (shellLabel) {
			shellLabel.classList.add('blakol-cfw-form__label--sr-only');
		}
	}

	// When the field label is hidden ("Show label" off, or borrowed above),
	// its required marker is hidden too, so add one beside the box.
	// `aria-hidden` because the input's `required` already announces it.
	if (
		field.isRequired &&
		(!field.label || field.showLabel === false || borrowsFieldLabel)
	) {
		const requiredMark = document.createElement('span');
		requiredMark.className = 'blakol-cfw-form__required';
		requiredMark.setAttribute('aria-hidden', 'true');
		requiredMark.textContent = '*';
		label.appendChild(requiredMark);
	}
	inputSlot.appendChild(label);
	appendHelp(wrapper, field, helpId);
	container.appendChild(wrapper);
});
