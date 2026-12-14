/**
 * Interactive renderer for the `tel` field type.
 *
 * Mirror of `src/FieldTypes/Free/TelephoneField.php`. Optional
 * `config.pattern` maps to the native HTML5 `pattern` attribute; the
 * PHP side re-validates it on submit.
 */

import { register } from './registry';
import { appendHelp, buildShell } from './shell';
import { applyMaxLength } from './textLimit';

register('tel', (field, form, container) => {
	const { wrapper, inputId, helpId, inputSlot } = buildShell(field, form);

	const input = document.createElement('input');
	input.type = 'tel';
	input.id = inputId;
	input.className = 'blakol-cfw-form__input blakol-cfw-form__input--tel';
	input.name = `blakol_cfw_field[${field.key}]`;
	applyMaxLength(input, field.config);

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
	if (typeof config.pattern === 'string' && config.pattern !== '') {
		input.pattern = config.pattern;
	}

	input.addEventListener('input', (event) => {
		form.setValue(field.key, event.target.value);
	});

	inputSlot.appendChild(input);
	appendHelp(wrapper, field, helpId);
	container.appendChild(wrapper);
});
