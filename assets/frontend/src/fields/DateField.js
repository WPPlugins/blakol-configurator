/**
 * Interactive renderer for the `date` field type.
 *
 * Mirrors `src/FieldTypes/Free/DateField.php`. Uses the native
 * `<input type="date">`, with no date library. The value is the ISO
 * `YYYY-MM-DD` string the control submits.
 */

import { register } from './registry';
import { appendHelp, buildShell } from './shell';

/** Strict `YYYY-MM-DD` shape check (PHP re-validates the calendar date). */
const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;

register('date', (field, form, container) => {
	const { wrapper, inputId, helpId, inputSlot } = buildShell(field, form);

	const input = document.createElement('input');
	input.type = 'date';
	input.id = inputId;
	input.className = 'blakol-cfw-form__input blakol-cfw-form__input--date';
	input.name = `blakol_cfw_field[${field.key}]`;

	const initial = form.getValue(field.key);
	const initialString =
		initial === undefined || initial === null ? '' : String(initial);
	if (ISO_RE.test(initialString)) {
		input.value = initialString;
	}

	if (field.isRequired) {
		input.required = true;
	}
	if (helpId) {
		input.setAttribute('aria-describedby', helpId);
	}

	const config =
		field.config && typeof field.config === 'object' ? field.config : {};
	if (typeof config.min === 'string' && ISO_RE.test(config.min)) {
		input.min = config.min;
	}
	if (typeof config.max === 'string' && ISO_RE.test(config.max)) {
		input.max = config.max;
	}

	input.addEventListener('input', (event) => {
		form.setValue(field.key, event.target.value);
	});

	inputSlot.appendChild(input);
	appendHelp(wrapper, field, helpId);
	container.appendChild(wrapper);
});
