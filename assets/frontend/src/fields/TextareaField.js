/**
 * Interactive renderer for the `textarea` field type.
 *
 * Mirror of `src/FieldTypes/Free/TextareaField.php`.
 */

import { register } from './registry';
import { appendHelp, buildShell } from './shell';
import { applyMaxLength } from './textLimit';

register('textarea', (field, form, container) => {
	const { wrapper, inputId, helpId, inputSlot } = buildShell(field, form);

	const textarea = document.createElement('textarea');
	textarea.id = inputId;
	textarea.className =
		'blakol-cfw-form__input blakol-cfw-form__input--textarea';
	textarea.name = `blakol_cfw_field[${field.key}]`;

	const initial = form.getValue(field.key);
	textarea.value =
		initial === undefined || initial === null ? '' : String(initial);

	if (field.placeholder) {
		textarea.placeholder = field.placeholder;
	}
	if (field.isRequired) {
		textarea.required = true;
	}
	if (helpId) {
		textarea.setAttribute('aria-describedby', helpId);
	}

	const config =
		field.config && typeof field.config === 'object' ? field.config : {};
	const rows = Number(config.rows) || 4;
	textarea.rows = rows > 0 ? rows : 4;

	applyMaxLength(textarea, config);

	textarea.addEventListener('input', (event) => {
		form.setValue(field.key, event.target.value);
	});

	inputSlot.appendChild(textarea);
	appendHelp(wrapper, field, helpId);
	container.appendChild(wrapper);
});
