/**
 * Interactive renderer for the `radio` field type, drawn as a set of
 * single-select buttons rather than a list of radio dots.
 *
 * Mirrors `src/FieldTypes/Free/RadioField.php`. Each option is a `<label>`
 * wrapping a visually hidden but focusable `<input type="radio">`, inside a
 * `role="radiogroup"`. It stays independent of the swatch helpers so they are
 * not pulled into the core bundle.
 *
 * layout.css styles both looks from the classes and the `is-selected` state:
 * bordered buttons through the `--blakol-cfw-radio-*` tokens, or, with
 * `config.segmented`, one connected toggle
 * (`.blakol-cfw-form__buttons--segmented`).
 */

import { applyOptionExtras } from './optionExtras';
import { normalizeOptions } from './options';
import { register } from './registry';
import { appendHelp, buildShell } from './shell';

register('radio', (field, form, container) => {
	const { wrapper, inputId, helpId, inputSlot, labelId } = buildShell(
		field,
		form
	);

	const config =
		field.config && typeof field.config === 'object' ? field.config : {};
	const options = normalizeOptions(config.options);
	// Opt-in: clicking the selected option again clears it, which a native
	// radio does not allow.
	const allowDeselect = !!config.allow_deselect;
	// Segmented look: one connected toggle with equal segments, so per-option
	// widths are ignored.
	const segmented = !!config.segmented;

	const group = document.createElement('div');
	group.className = 'blakol-cfw-form__buttons';
	group.setAttribute('role', 'radiogroup');
	if (labelId) {
		group.setAttribute('aria-labelledby', labelId);
	}
	if (helpId) {
		group.setAttribute('aria-describedby', helpId);
	}
	// With option widths, `.blakol-cfw-cols` lays the group out with no gap so
	// the `blakol-cfw-col--*` percentages add up exactly. Without widths the
	// group uses an inline flex layout with a gap.
	const hasWidths = !segmented && options.some((o) => o && o.layout_width);
	if (segmented) {
		group.classList.add('blakol-cfw-form__buttons--segmented');
	} else if (hasWidths) {
		group.classList.add('blakol-cfw-cols');
	} else {
		Object.assign(group.style, {
			display: 'flex',
			flexWrap: 'wrap',
			gap: '8px',
		});
	}

	const initial = form.getValue(field.key);
	const initialString =
		initial === undefined || initial === null ? '' : String(initial);
	// The current selection, so a label click can tell a re-click (deselect)
	// from a new pick without relying on native radio event order.
	let currentValue = initialString;

	options.forEach((opt, index) => {
		const selected = opt.value === initialString;

		const label = document.createElement('label');
		label.className = `blakol-cfw-form__button${
			selected ? ' is-selected' : ''
		}`;

		const radio = document.createElement('input');
		radio.type = 'radio';
		radio.id = `${inputId}-${index}`;
		radio.name = `blakol_cfw_field[${field.key}]`;
		radio.value = opt.value;
		if (field.isRequired) {
			radio.required = true;
		}
		if (selected) {
			radio.checked = true;
		}
		// Visually hidden but still focusable and usable from the keyboard.
		Object.assign(radio.style, {
			position: 'absolute',
			width: '1px',
			height: '1px',
			margin: '-1px',
			padding: '0',
			overflow: 'hidden',
			clip: 'rect(0 0 0 0)',
			border: '0',
		});
		radio.addEventListener('change', () => {
			if (!radio.checked) {
				// Unchecked by a reset (`applyValueToDom`), since a shopper's
				// own pick never fires `change` on the radio it leaves. Clear
				// the highlight and the remembered value, or the next click on
				// this option would be read as a deselect.
				if (currentValue === opt.value) {
					currentValue = '';
					label.classList.remove('is-selected');
				}
				return;
			}
			currentValue = opt.value;
			form.setValue(field.key, opt.value);
			group.querySelectorAll('.blakol-cfw-form__button').forEach((el) => {
				el.classList.remove('is-selected');
			});
			label.classList.add('is-selected');
		});

		// Clicking the selected option's label clears it: `preventDefault()`
		// stops the label from re-checking its radio. A new pick falls through
		// to the `change` handler above. Space on the keyboard ends up here too.
		if (allowDeselect) {
			label.addEventListener('click', (e) => {
				if (currentValue !== opt.value) {
					return;
				}
				e.preventDefault();
				currentValue = '';
				radio.checked = false;
				form.setValue(field.key, '');
				group
					.querySelectorAll('.blakol-cfw-form__button')
					.forEach((el) => {
						el.classList.remove('is-selected');
					});
			});
		}

		const face = document.createElement('span');
		face.className = 'blakol-cfw-form__button-face';
		face.textContent = opt.label;

		label.appendChild(radio);
		label.appendChild(face);
		// Per-option width class and description, except on the segmented
		// toggle, whose segments are equal and compact.
		if (!segmented) {
			applyOptionExtras(label, opt, hasWidths);
		}
		group.appendChild(label);
	});

	inputSlot.appendChild(group);
	appendHelp(wrapper, field, helpId);
	container.appendChild(wrapper);
});
