/**
 * The lowest amount a pricing mode's amount box accepts, shared by a field's
 * own price (`PricingSection`) and each option's price (`optionPricing`).
 */

/**
 * The lowest percentage of the base price a field may add: −100, the whole
 * price. A flat fee has no floor, since the engine stops the total at zero.
 * Matches `PricingSanitizer::MIN_PERCENTAGE` on the server.
 */
export const MIN_PERCENTAGE = -100;

/**
 * The lowest amount a mode's amount box accepts, or undefined for no floor.
 *
 * @param mode        The pricing mode.
 * @param nonNegative Modes whose amount cannot be negative at all (a rate,
 *                    a new base price).
 * @return The floor, or undefined.
 */
export function amountFloor(
	mode: string,
	nonNegative: readonly string[] = []
): number | undefined {
	if (mode === 'percentage') {
		return MIN_PERCENTAGE;
	}
	return nonNegative.includes(mode) ? 0 : undefined;
}

/**
 * An amount held to its mode's floor.
 *
 * Used when a change of mode carries the old amount over, since that amount
 * never passed through the new mode's box.
 *
 * @param amount      The amount carried over.
 * @param mode        The pricing mode it now belongs to.
 * @param nonNegative Modes whose amount cannot be negative at all.
 * @return The amount, lifted to the floor where it was below it.
 */
export function clampAmount(
	amount: number,
	mode: string,
	nonNegative: readonly string[] = []
): number {
	const floor = amountFloor(mode, nonNegative);
	return floor !== undefined && amount < floor ? floor : amount;
}
