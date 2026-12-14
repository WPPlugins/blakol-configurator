/**
 * Interactive renderer for the `text` field type.
 *
 * Mirror of `src/FieldTypes/Free/TextField.php`. The PHP side handles
 * server-side rendering and validation; this module handles the live
 * product-page UX. Registers itself on import.
 */

import { applyDigitsOnly } from './digitsOnly';
import { register } from './registry';
import { appendHelp, buildShell } from './shell';
import { applyMaxLength } from './textLimit';

register('text', (field, form, container) => {
	const { wrapper, inputId, helpId, inputSlot } = buildShell(field, form);

	const input = document.createElement('input');
	input.type = 'text';
	input.id = inputId;
	input.className = 'blakol-cfw-form__input';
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
	applyMaxLength(input, config);
	if (config.digits_only) {
		// Before the listener below, so the FORM stores the cleaned value.
		applyDigitsOnly(input);
	}

	input.addEventListener('input', (event) => {
		form.setValue(field.key, event.target.value);
	});

	inputSlot.appendChild(input);
	appendHelp(wrapper, field, helpId);
	container.appendChild(wrapper);
});
