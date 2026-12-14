/**
 * Show a field value in its DOM controls after code has set it (Start over,
 * a reset on variation change).
 *
 * `Form.setValue()` updates state and fires `FIELD_CHANGE`, but field handlers
 * only redraw on their control's own events. This sets the controls and fires
 * native `input` and `change` events, so a swatch marks its card, a radio
 * unchecks and so on. An empty value clears the field.
 */

/* eslint-disable jsdoc/require-jsdoc */

/**
 * Apply a single (fieldKey, value) pair by simulating user input on
 * every matching control. Supports text/textarea/number/email/tel/url
 * inputs (single value), `<select>` (single), radio groups (single
 * value), checkbox + checkbox-group (array value) and multi-select.
 * An empty string / empty array clears the control(s).
 *
 * @param {HTMLElement} root     FORM root element.
 * @param {string}      fieldKey Field key.
 * @param {unknown}     value    Value to reflect ('' / [] clears).
 */
export function applyValueToDom(root, fieldKey, value) {
	if (!root || typeof fieldKey !== 'string') {
		return;
	}
	const escaped = fieldKey.replace(/"/g, '\\"');
	const grouped = root.querySelectorAll(
		'[name="blakol_cfw_field[' +
			escaped +
			']"], [name="blakol_cfw_field[' +
			escaped +
			'][]"]'
	);

	// A radio or checkbox group is a group even with one option: a single
	// checkbox named `…[key][]` still takes a list.
	const first = grouped[0];
	const inputType =
		first && first.tagName === 'INPUT'
			? (first.getAttribute('type') || '').toLowerCase()
			: '';
	const isGroup =
		grouped.length > 1 ||
		inputType === 'radio' ||
		(inputType === 'checkbox' && /\[\]$/.test(first.name));

	if (isGroup) {
		// Radio or checkbox group: check each control whose value is in
		// the target (a string or an array of strings).
		const target = Array.isArray(value)
			? value.map(String)
			: [String(value)];
		grouped.forEach((el) => {
			const v = el.getAttribute('value');
			if (v !== null) {
				el.checked = target.includes(v);
			}
		});
		grouped.forEach((el) => {
			el.dispatchEvent(new Event('change', { bubbles: true }));
		});
		return;
	}

	// The single control, under either form of the name: a Multi-select is a
	// lone `<select multiple>` named `…[key][]`.
	const single = first;
	if (!single) {
		return;
	}

	const tag = single.tagName.toLowerCase();
	if (tag === 'select') {
		if (single.multiple) {
			// A list selects those options; anything else ('' on a reset)
			// selects none.
			const target = Array.isArray(value) ? value.map(String) : [];
			Array.from(single.options).forEach((opt) => {
				opt.selected = target.includes(opt.value);
			});
		} else {
			single.value = String(value);
		}
		single.dispatchEvent(new Event('change', { bubbles: true }));
		return;
	}

	const type = (single.getAttribute('type') || '').toLowerCase();
	if (type === 'checkbox') {
		single.checked = value === true || value === '1' || value === 1;
		single.dispatchEvent(new Event('change', { bubbles: true }));
		return;
	}

	// Text / textarea / number / email / etc.
	single.value = String(value);
	single.dispatchEvent(new Event('input', { bubbles: true }));
	single.dispatchEvent(new Event('change', { bubbles: true }));
}
