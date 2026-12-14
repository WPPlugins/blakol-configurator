/**
 * Presentation helpers for options and fields: responsive width classes and
 * the option `description` block.
 *
 * A stored `layout_width` ({ mobile, desktop }) maps to the `blakol-cfw-col`
 * classes in `layout.css`, which switch at one 768px breakpoint. There are
 * two kinds of caller:
 *   - options of a choice group: in a group where any option has a width,
 *     every option gets at least `blakol-cfw-col` (full width) so they all
 *     join the grid;
 *   - fields (every other input, through `shell.js`): a field gets classes
 *     only when it has a width, otherwise it stays a full-width block.
 *
 * `description` and `layout_width` are drawn whenever a stored option has
 * them.
 */

import { scrub } from './htmlScrub';

/**
 * The allowed width tokens. Keep in sync with `widthControl.tsx` and PHP.
 */
const WIDTH_TOKENS = ['100', '75', '50', '33', '25'];

/**
 * Coerce a raw value to a known token, defaulting to `100`.
 *
 * @param {unknown} value Raw stored value.
 * @return {string} A valid width token.
 */
function token(value) {
	const s = String(value);
	return WIDTH_TOKENS.includes(s) ? s : '100';
}

/**
 * Classes for one option: always `blakol-cfw-col` (a grid cell, full width
 * by default), plus desktop and mobile modifiers when the option has a width.
 *
 * @param {unknown} width This option's raw `layout_width`.
 * @return {string[]} Class list to add to the option element.
 */
export function optionWidthClasses(width) {
	const classes = ['blakol-cfw-col'];
	if (width && typeof width === 'object') {
		classes.push(
			`blakol-cfw-col--d${token(width.desktop)}`,
			`blakol-cfw-col--m${token(width.mobile)}`
		);
	}
	return classes;
}

/**
 * Classes for a field: none when it has no width (a full-width block),
 * otherwise `blakol-cfw-col` plus the desktop and mobile modifiers.
 *
 * @param {unknown} width The field's raw `config.layout_width`.
 * @return {string[]} Class list to add to the field wrapper (possibly empty).
 */
export function fieldWidthClasses(width) {
	return width && typeof width === 'object' ? optionWidthClasses(width) : [];
}

/**
 * Add the width classes and description to one rendered option.
 *
 * @param {HTMLElement} el        The option element (a `<label>`).
 * @param {Object}      opt       The normalised option.
 * @param {boolean}     hasWidths Whether any option in the group has a
 *                                width, so every option joins the grid.
 */
export function applyOptionExtras(el, opt, hasWidths) {
	if (hasWidths) {
		optionWidthClasses(opt.layout_width).forEach((c) =>
			el.classList.add(c)
		);
	}

	if (opt.description) {
		// Radio and swatch labels are inline-flex; this class lets them wrap
		// so the description sits on its own line under the option face, at
		// the top of the card. Checkbox labels stack without it.
		el.classList.add('blakol-cfw-option--has-desc');
		const desc = document.createElement('div');
		desc.className = 'blakol-cfw-option-desc';
		desc.appendChild(scrub(opt.description));
		el.appendChild(desc);
	}
}
