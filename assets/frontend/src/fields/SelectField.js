/**
 * Interactive renderer for the `select` field type.
 *
 * Mirrors `src/FieldTypes/Free/SelectField.php`. Options come from
 * `field.config.options` in any of the three shapes PHP accepts, and are
 * normalized the same way here.
 */

import { normalizeOptions } from './options';
import { register } from './registry';
import { appendHelp, buildShell } from './shell';

register('select', (field, form, container) => {
	const { wrapper, inputId, helpId, inputSlot } = buildShell(field, form);

	const select = document.createElement('select');
	select.id = inputId;
	select.className = 'blakol-cfw-form__input blakol-cfw-form__input--select';
	select.name = `blakol_cfw_field[${field.key}]`;
	if (field.isRequired) {
		select.required = true;
	}
	if (helpId) {
		select.setAttribute('aria-describedby', helpId);
	}

	const config =
		field.config && typeof field.config === 'object' ? field.config : {};
	const options = normalizeOptions(config.options);
	const placeholderLabel =
		config.placeholder !== undefined ? String(config.placeholder) : '';
	const initial = form.getValue(field.key);
	const initialString =
		initial === undefined || initial === null ? '' : String(initial);

	// Placeholder option: visible when not required, or whenever an
	// explicit placeholder label is configured (matches PHP render).
	if (placeholderLabel !== '' || !field.isRequired) {
		const blank = document.createElement('option');
		blank.value = '';
		blank.textContent = placeholderLabel;
		select.appendChild(blank);
	}

	options.forEach((opt) => {
		const el = document.createElement('option');
		el.value = opt.value;
		el.textContent = opt.label;
		select.appendChild(el);
	});

	select.value = initialString;

	select.addEventListener('change', (event) => {
		form.setValue(field.key, event.target.value);
	});

	inputSlot.appendChild(select);
	appendHelp(wrapper, field, helpId);
	container.appendChild(wrapper);
});
