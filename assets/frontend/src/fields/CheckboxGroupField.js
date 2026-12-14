/**
 * Interactive renderer for the `checkbox_group` field type.
 *
 * Mirrors `src/FieldTypes/Free/CheckboxGroupField.php`. The stored value is
 * an array of the chosen option values.
 */

import { applyOptionExtras } from './optionExtras';
import { normalizeOptions } from './options';
import { register } from './registry';
import { appendHelp, buildShell } from './shell';

/**
 * Coerce the current value into a string[] (matches PHP
 * `to_value_array()`).
 *
 * @param {unknown} value Raw value.
 * @return {string[]} Selected values.
 */
function toValueArray(value) {
	if (Array.isArray(value)) {
		return value
			.filter((v) => typeof v === 'string' || typeof v === 'number')
			.map(String);
	}
	if (
		(typeof value === 'string' || typeof value === 'number') &&
		String(value) !== ''
	) {
		return [String(value)];
	}
	return [];
}

register('checkbox_group', (field, form, container) => {
	const { wrapper, inputId, helpId, inputSlot, labelId } = buildShell(
		field,
		form
	);

	const config =
		field.config && typeof field.config === 'object' ? field.config : {};
	const options = normalizeOptions(config.options);

	const group = document.createElement('div');
	group.className = 'blakol-cfw-form__checkbox-group';
	group.setAttribute('role', 'group');
	if (labelId) {
		group.setAttribute('aria-labelledby', labelId);
	}
	if (helpId) {
		group.setAttribute('aria-describedby', helpId);
	}
	// Options with their own widths turn the group into a grid.
	const hasWidths = options.some((o) => o && o.layout_width);
	if (hasWidths) {
		group.classList.add('blakol-cfw-cols');
	}

	// `rows` (default) puts one option per line, `inline` wraps them across.
	// Ignored when options carry widths, since the grid already sets the layout.
	if (!hasWidths && 'inline' === config.layout) {
		group.classList.add('blakol-cfw-form__checkbox-group--inline');
	}

	const selected = new Set(toValueArray(form.getValue(field.key)));

	options.forEach((opt, index) => {
		const optId = `${inputId}-${index}`;
		const label = document.createElement('label');
		label.className = 'blakol-cfw-form__checkbox';

		const box = document.createElement('input');
		box.type = 'checkbox';
		box.id = optId;
		box.name = `blakol_cfw_field[${field.key}][]`;
		box.value = opt.value;
		if (selected.has(opt.value)) {
			box.checked = true;
		}
		box.addEventListener('change', () => {
			if (box.checked) {
				selected.add(opt.value);
			} else {
				selected.delete(opt.value);
			}
			form.setValue(field.key, Array.from(selected));
		});

		const text = document.createElement('span');
		text.textContent = opt.label;

		label.appendChild(box);
		label.appendChild(text);
		// Per-option width class and description.
		applyOptionExtras(label, opt, hasWidths);
		group.appendChild(label);
	});

	inputSlot.appendChild(group);
	appendHelp(wrapper, field, helpId);
	container.appendChild(wrapper);
});
