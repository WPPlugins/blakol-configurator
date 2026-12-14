/**
 * Interactive renderer for the `number` field type.
 *
 * Mirror of `src/FieldTypes/Free/NumberField.php`. Stores the value
 * as a Number when it parses cleanly, otherwise as the raw string
 * (so partial inputs like "1." mid-typing don't get clobbered).
 */

import { register } from './registry';
import { appendHelp, buildShell } from './shell';

register('number', (field, form, container) => {
	const { wrapper, inputId, helpId, inputSlot } = buildShell(field, form);

	const input = document.createElement('input');
	input.type = 'number';
	input.id = inputId;
	input.className = 'blakol-cfw-form__input blakol-cfw-form__input--number';
	input.name = `blakol_cfw_field[${field.key}]`;

	const initial = form.getValue(field.key);
	input.value =
		initial === undefined || initial === null ? '' : String(initial);

	if (field.placeholder) {
		input.placeholder = field.placeholder;
	}
	if (field.isRequired) {
		input.required = true;
	}
	if (helpId) {
		input.setAttribute('aria-describedby', helpId);
	}

	const config =
		field.config && typeof field.config === 'object' ? field.config : {};
	if (config.min !== undefined && config.min !== null) {
		input.min = String(config.min);
	}
	if (config.max !== undefined && config.max !== null) {
		input.max = String(config.max);
	}
	if (config.step !== undefined && config.step !== null) {
		input.step = String(config.step);
	}

	input.addEventListener('input', (event) => {
		const raw = event.target.value;
		if (raw === '') {
			form.setValue(field.key, '');
			return;
		}
		const parsed = Number(raw);
		// Pass the raw string when parsing fails (mid-typing like "1." or
		// "-") so we don't clobber the user's in-progress entry. Validation
		// on submit catches genuinely-bad values.
		form.setValue(field.key, Number.isFinite(parsed) ? parsed : raw);
	});

	inputSlot.appendChild(input);
	appendHelp(wrapper, field, helpId);
	container.appendChild(wrapper);
});
