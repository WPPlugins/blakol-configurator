/**
 * Interactive renderer for the `email` field type.
 *
 * Mirrors `src/FieldTypes/Free/EmailField.php`. The native
 * `<input type="email">` gives a browser-side hint; the server's `is_email()`
 * check is what counts.
 *
 * The box is capped at 254 characters (the longest valid address), and the
 * browser's own message, which quotes the whole value back, is replaced with
 * a short translated one.
 */

import { label } from '../labels';
import { register } from './registry';
import { appendHelp, buildShell } from './shell';
import { EMAIL_MAX_LENGTH } from './textLimit';

/**
 * Replace the browser's value-quoting "malformed" message with a short one.
 * A custom message keeps the box invalid exactly when the browser's own
 * check fails, so `Form.nativeIssues()` and the bubble both read it.
 *
 * @param {HTMLInputElement} input The email box.
 */
function syncEmailMessage(input) {
	input.setCustomValidity('');
	if (input.validity.typeMismatch) {
		input.setCustomValidity(
			label('email_invalid', 'Please enter a valid email address.')
		);
	}
}

register('email', (field, form, container) => {
	const { wrapper, inputId, helpId, inputSlot } = buildShell(field, form);

	const input = document.createElement('input');
	input.type = 'email';
	input.id = inputId;
	input.className = 'blakol-cfw-form__input blakol-cfw-form__input--email';
	input.name = `blakol_cfw_field[${field.key}]`;
	input.autocomplete = 'email';
	input.maxLength = EMAIL_MAX_LENGTH;

	const initial = form.getValue(field.key);
	input.value =
		initial === undefined || initial === null ? '' : String(initial);
	syncEmailMessage(input);

	if (field.placeholder) {
		input.placeholder = field.placeholder;
	}
	if (field.isRequired) {
		input.required = true;
	}
	if (helpId) {
		input.setAttribute('aria-describedby', helpId);
	}

	input.addEventListener('input', (event) => {
		syncEmailMessage(input);
		form.setValue(field.key, event.target.value);
	});

	inputSlot.appendChild(input);
	appendHelp(wrapper, field, helpId);
	container.appendChild(wrapper);
});
