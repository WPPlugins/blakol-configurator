/**
 * The display mode pickers' choices, shared by the create-FORM modal and the
 * edit-page header: Embedded, then the modes another bundle adds
 * (`addDisplayModes()` in `./registry`).
 */

import { __ } from '@wordpress/i18n';

import { addedDisplayModes, type DisplayModeChoice } from './registry';
import type { FormDisplayMode } from './types';

/** The built-in mode. */
function embedded(): DisplayModeChoice {
	return {
		value: 'embedded',
		label: __('Embedded (in product page)', 'blakol-configurator'),
	};
}

/**
 * The create dialog's choices: every one that may be picked.
 *
 * Multistep is not a display mode; it is the per-FORM
 * `settings.is_multistep` toggle, and any mode can host it.
 *
 * @return SelectControl options.
 */
export function createDisplayModes(): DisplayModeChoice[] {
	return [embedded(), ...addedDisplayModes(null)].filter((o) => !o.disabled);
}

/**
 * The edit page's choices. The FORM's stored mode stays listed, disabled
 * when nothing offers it, so the picker still matches it and a save does
 * not change it.
 *
 * @param current The FORM's stored mode.
 * @return SelectControl options.
 */
export function editDisplayModes(
	current: FormDisplayMode | null
): DisplayModeChoice[] {
	const all = [embedded(), ...addedDisplayModes(current)];
	if (current && !all.some((o) => o.value === current)) {
		all.push({ value: current, label: current, disabled: true });
	}
	return all;
}
