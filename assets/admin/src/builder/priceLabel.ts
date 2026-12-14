/**
 * A short price label for a field's row, shown in both builder views.
 *
 * When the price is one number it shows the amount ("+5,00 zł", "+10%"),
 * so the author can add the rows up by eye. An added mode labels itself
 * (`addPriceLabel()`) or shows its short name from the settings window.
 */

import { __, sprintf } from '@wordpress/i18n';

// The storefront's own formatter, so a price reads here as it will there.
import {
	formatMoney,
	normalizeCurrencyFormat,
} from '../../../frontend/src/money';
import { addedPriceLabel } from './registry';
import type { FieldPricing } from './types';
import { pricingBadge } from './views/fields/PricingSection';

/** The currency format `money.js` works with. */
export type MoneyFormat = ReturnType<typeof normalizeCurrencyFormat>;

/** A real minus sign: a hyphen beside a number reads as a dash. */
const MINUS = '−';

/**
 * The store's currency format from the builder's boot data, with
 * WooCommerce's defaults when the boot data has none.
 *
 * @return The format.
 */
export function builderMoneyFormat(): MoneyFormat {
	const boot = (
		window as unknown as {
			blakolCfwAdmin?: { previewContext?: { currency_format?: unknown } };
		}
	).blakolCfwAdmin;
	return normalizeCurrencyFormat(boot?.previewContext?.currency_format);
}

/**
 * A plain number the way the store writes one: its own decimal mark, and
 * no trailing zeros ("10", "7,5").
 *
 * @param value  The number.
 * @param format The store's currency format.
 * @return The text.
 */
function plainNumber(value: number, format: MoneyFormat): string {
	const text = String(Math.round(Math.abs(value) * 10000) / 10000);
	return text.replace('.', format.decimalSep);
}

/**
 * The label for a field's row, or null when the field adds nothing to the
 * price.
 *
 * A flat fee or percentage of zero charges nothing and gets no label.
 *
 * @param pricing The field's stored pricing, or null for none.
 * @param format  The store's currency format.
 * @return The label, or null for no label.
 */
export function fieldPriceLabel(
	pricing: FieldPricing | null,
	format: MoneyFormat = builderMoneyFormat()
): string | null {
	if (!pricing) {
		return null;
	}
	const amount = Number(pricing.amount) || 0;
	const sign = amount < 0 ? MINUS : '+';
	const money = (): string => sign + formatMoney(Math.abs(amount), format);

	switch (pricing.mode) {
		case 'flat':
			return amount === 0 ? null : money();
		case 'percentage':
			return amount === 0
				? null
				: `${sign}${plainNumber(amount, format)}%`;
		default: {
			const added = addedPriceLabel(pricing.mode, {
				amount,
				signed: money,
				plain: () => formatMoney(amount, format),
			});
			// Not one number: the mode's short name (null for "none").
			return undefined === added ? pricingBadge(pricing) : added;
		}
	}
}

/**
 * Tooltip text naming the pricing mode, for labels that show only a number.
 *
 * @param pricing The field's stored pricing, or null for none.
 * @return The tooltip text, or '' when there is nothing to add.
 */
export function fieldPriceHint(pricing: FieldPricing | null): string {
	const mode = pricingBadge(pricing);
	return mode
		? sprintf(
				/* translators: %s: pricing mode, e.g. "Flat fee" */
				__('Pricing: %s', 'blakol-configurator'),
				mode
			)
		: '';
}
