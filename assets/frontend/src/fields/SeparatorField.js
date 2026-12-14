/**
 * Interactive renderer for the `separator` field type (display-only).
 *
 * Mirrors `src/FieldTypes/Free/SeparatorField.php`. Draws a divider between
 * fields: a horizontal rule (`line`) or an empty gap (`space`), with an
 * optional centered label and custom class. Collects no value.
 *
 * Like `HtmlField`, it builds its own wrapper instead of using `buildShell`,
 * whose template expects a label, help text and an input. Style it with CSS
 * on `blakol-cfw-form__separator--line` / `--space` and the custom class.
 */

import { register } from './registry';
import { sanitizeClassList } from './classList';

register('separator', (field, form, container) => {
	const config =
		field.config && typeof field.config === 'object' ? field.config : {};
	const variant = config.variant === 'space' ? 'space' : 'line';
	const label = typeof config.label === 'string' ? config.label : '';
	// Same class filtering as PHP `sanitize_html_class()`, so both renders
	// emit the same classes.
	const extra = sanitizeClassList(config.class);

	const wrapper = document.createElement('div');
	wrapper.className =
		'blakol-cfw-form__field blakol-cfw-form__field--separator';
	wrapper.setAttribute('data-field-key', field.key);

	const sep = document.createElement('div');
	let cls = `blakol-cfw-form__separator blakol-cfw-form__separator--${variant}`;
	// Tells the stylesheet a label is present without `:has()`. On a line it
	// draws the second half of the rule as `::after`, so the label sits
	// between the two halves.
	if (label !== '') {
		cls += ' blakol-cfw-form__separator--labelled';
	}
	if (extra !== '') {
		cls += ` ${extra}`;
	}
	sep.className = cls;

	if (variant === 'line') {
		const rule = document.createElement('hr');
		rule.className = 'blakol-cfw-form__separator-rule';
		sep.appendChild(rule);
	} else if (label === '') {
		// A decorative gap with nothing to announce.
		sep.setAttribute('aria-hidden', 'true');
	}

	if (label !== '') {
		const span = document.createElement('span');
		span.className = 'blakol-cfw-form__separator-label';
		span.textContent = label;
		sep.appendChild(span);
	}

	wrapper.appendChild(sep);
	container.appendChild(wrapper);
});
