/**
 * Keeps each option's price entry with its option.
 *
 * Options (`config.options`) and their prices (`pricing.options`) are stored
 * apart and joined by the option's value, so a rename or removal must go
 * through {@link rekeyOptionPricing} / {@link pruneOptionPricing}.
 */

import type { FieldPricing } from '../../types';

/**
 * Move a price entry when an option's value is renamed.
 *
 * Returns undefined when there is nothing to move: no pricing, no entry under
 * the old value, or the value did not change.
 *
 * @param pricing  The field's pricing blob (may be null).
 * @param oldValue Value before the edit.
 * @param newValue Value after the edit.
 * @return Next `pricing.options`, or undefined when unchanged.
 */
export function rekeyOptionPricing(
	pricing: FieldPricing | null | undefined,
	oldValue: string,
	newValue: string
): FieldPricing['options'] | undefined {
	if (
		!pricing ||
		oldValue === newValue ||
		!Object.prototype.hasOwnProperty.call(pricing.options, oldValue)
	) {
		return undefined;
	}
	const next = { ...pricing.options };
	next[newValue] = next[oldValue];
	delete next[oldValue];
	return next;
}

/**
 * Drop a removed option's price entry.
 *
 * @param pricing The field's pricing blob (may be null).
 * @param value   The removed option's value.
 * @return Next `pricing.options`, or undefined when unchanged.
 */
export function pruneOptionPricing(
	pricing: FieldPricing | null | undefined,
	value: string
): FieldPricing['options'] | undefined {
	if (
		!pricing ||
		!Object.prototype.hasOwnProperty.call(pricing.options, value)
	) {
		return undefined;
	}
	const next = { ...pricing.options };
	delete next[value];
	return next;
}
