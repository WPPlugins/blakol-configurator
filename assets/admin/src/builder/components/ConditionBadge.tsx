/**
 * The small round "IF" mark beside a field's type, in both builder views,
 * on fields that are shown only when a show/hide rule holds.
 *
 * It reads the field's draft `conditions`, so it updates before anything is
 * saved. Renders nothing for a field without a rule.
 */

import { __, _x } from '@wordpress/i18n';

import { isConditionLeaf } from '../conditionRefs';
import type { FieldConditionNode } from '../types';

interface ConditionBadgeProps {
	/** The field's stored show/hide rule tree, or null for none. */
	conditions: FieldConditionNode | null | undefined;
}

/**
 * Does this rule tree hold at least one rule?
 *
 * Null means "Conditional logic" is off. A group with no rules at any depth
 * does not count either, as both engines treat an empty group as "show".
 *
 * @param node The field's `conditions` (or null).
 * @return True when at least one rule sits anywhere in the tree.
 */
export function hasConditionRule(
	node: FieldConditionNode | null | undefined
): boolean {
	if (!node) {
		return false;
	}
	if (isConditionLeaf(node)) {
		return true;
	}
	return (
		Array.isArray(node.rules) &&
		node.rules.some((rule) => hasConditionRule(rule))
	);
}

export function ConditionBadge({
	conditions,
}: ConditionBadgeProps): JSX.Element | null {
	if (!hasConditionRule(conditions)) {
		return null;
	}
	const hint = __(
		'This field is shown only when its conditions are met',
		'blakol-configurator'
	);
	return (
		<span className="blakol-cfw-if-badge" title={hint}>
			<span aria-hidden="true">
				{_x(
					'IF',
					'round mark on a field that has show/hide conditions; 2–3 letters at most',
					'blakol-configurator'
				)}
			</span>
			<span className="screen-reader-text">{hint}</span>
		</span>
	);
}

export default ConditionBadge;
