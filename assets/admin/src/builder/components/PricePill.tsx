/**
 * The small label on a field's row, in both builder views, that says what
 * the field costs (`priceLabel.ts`). Renders nothing for a field that adds
 * nothing to the price.
 */

import type { FieldPricing } from '../types';
import { fieldPriceHint, fieldPriceLabel } from '../priceLabel';

interface PricePillProps {
	/** The field's stored pricing, or null for none. */
	pricing: FieldPricing | null;
}

export function PricePill({ pricing }: PricePillProps): JSX.Element | null {
	const text = fieldPriceLabel(pricing);
	if (!text) {
		return null;
	}
	return (
		<span
			className="blakol-cfw-price-pill"
			// The mode in words; the pill itself may show only a number.
			title={fieldPriceHint(pricing)}
		>
			{text}
		</span>
	);
}

export default PricePill;
