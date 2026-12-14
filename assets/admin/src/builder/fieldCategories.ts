/**
 * How the field pickers (the panel's Add-field control and the canvas
 * palette) group the field catalogue.
 *
 * Groups describe what a field does for a shopper. Sections appear in the
 * explicit order below rather than in catalogue order.
 */

import { __ } from '@wordpress/i18n';

/** Section order in the picker. */
export const FIELD_CATEGORY_ORDER = [
	'basic',
	'selection',
	'specialized',
	'visual',
];

/**
 * Friendly section heading for a catalogue category.
 *
 * @param category Raw category id from the catalogue.
 * @return The heading to show.
 */
export function categoryLabel(category: string): string {
	switch (category) {
		case 'basic':
			return __('Basic', 'blakol-configurator');
		case 'selection':
			return __('Selection', 'blakol-configurator');
		case 'specialized':
			return __('Specialized', 'blakol-configurator');
		case 'visual':
			// Fields that arrange the form rather than ask the shopper
			// anything, such as a section box or a summary table.
			return __('Layout', 'blakol-configurator');
		default:
			return __('Other', 'blakol-configurator');
	}
}

/**
 * Sort key for a category. An id not in the order list sorts last.
 *
 * @param category Raw category id.
 * @return Its position, or a value past the end.
 */
export function categoryRank(category: string): number {
	const i = FIELD_CATEGORY_ORDER.indexOf(category);
	return -1 === i ? FIELD_CATEGORY_ORDER.length : i;
}
