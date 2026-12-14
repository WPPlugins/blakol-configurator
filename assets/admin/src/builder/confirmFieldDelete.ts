/**
 * The delete confirmation for a field, shared by the Fields & Steps list,
 * the Flow canvas node and the field editor's Delete button.
 *
 * It also lists the rules that read the field, since they are removed with
 * it, so the author can cancel and rewrite them first. It uses
 * `window.confirm` like the other delete prompts.
 */

import { __, _n, sprintf } from '@wordpress/i18n';

import { hasReferences, type FieldReferences } from './conditionRefs';
import { addedFieldReferenceLines } from './registry';

/**
 * Build the part of the prompt that lists the rules removed with the field.
 *
 * @param refs Where the field's key is used.
 * @return The warning text, or an empty string.
 */
function referencesWarning(refs: FieldReferences): string {
	if (!hasReferences(refs)) {
		return '';
	}

	const lines: string[] = [];
	if (refs.fields.length > 0) {
		lines.push(
			sprintf(
				/* translators: %s: comma-separated field names. */
				_n(
					'Show/hide rule on: %s',
					'Show/hide rules on: %s',
					refs.fields.length,
					'blakol-configurator'
				),
				refs.fields.join(', ')
			)
		);
	}
	lines.push(...addedFieldReferenceLines(refs));
	if (0 === lines.length) {
		return '';
	}

	return (
		'\n\n' +
		__(
			'These rules use this field and are removed with it:',
			'blakol-configurator'
		) +
		'\n• ' +
		lines.join('\n• ') +
		'\n\n' +
		__(
			'A field left with no rule is always shown; any other rule left empty is removed. Cancel if you would rather rewrite the rules first.',
			'blakol-configurator'
		)
	);
}

/**
 * Ask before deleting a field. Returns true when the author confirmed.
 *
 * @param isSection Whether the field is a Section box, whose grouped
 *                  fields move out instead of being deleted.
 * @param refs      Where the field's key is used as a condition source.
 * @return True to go ahead with the delete.
 */
export function confirmFieldDelete(
	isSection: boolean,
	refs: FieldReferences
): boolean {
	const lead = isSection
		? __(
				'Remove this section? Its grouped fields move back out — they are not deleted.',
				'blakol-configurator'
			)
		: __('Remove this field?', 'blakol-configurator');

	// eslint-disable-next-line no-alert
	return window.confirm(lead + referencesWarning(refs));
}
