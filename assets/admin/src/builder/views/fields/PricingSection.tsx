/**
 * The collapsible "Pricing" block of the field editor: no price change, a
 * flat fee or a percentage of the base price. Another bundle may replace the
 * whole block (`setPricingSection()` in `../../registry`) and name its own
 * modes (`addPricingBadge()`).
 *
 * A flat fee or percentage is one amount for the whole field, on every type;
 * on a choice field it applies whichever option is chosen.
 */

import { SelectControl } from '@wordpress/components';
import { __ } from '@wordpress/i18n';

import { SectionPanel } from '../../components/SectionPanel';
import { addedPricingBadge, fieldTypeTraits } from '../../registry';
import type { FieldDraft, FieldPricing } from '../../types';
import { amountFloor, clampAmount } from './amountFloor';
import { AmountInput } from './AmountInput';

interface PricingSectionProps {
	field: FieldDraft;
	onPatch: (patch: Partial<FieldDraft>) => void;
}

/**
 * The modes this block offers, the same as PHP
 * `PricingSanitizer::CORE_PRICING_MODES`.
 */
export const FREE_MODES = ['none', 'flat', 'percentage'];

// Field types with options.
const CHOICE_TYPES = ['select', 'radio', 'checkbox_group'];

const DEFAULT_PRICING: FieldPricing = {
	mode: 'none',
	amount: 0,
	options: {},
};

/**
 * Help line under the amount input, or undefined for none: on a choice field
 * the amount is one price for the whole field, and a flat fee is charged per
 * item, not once per line.
 *
 * @param mode     The field's pricing mode.
 * @param isChoice Whether the field has options.
 * @return The help text, or undefined.
 */
function amountHelp(
	mode: FieldPricing['mode'],
	isChoice: boolean
): string | undefined {
	const parts: string[] = [];
	if (isChoice) {
		parts.push(
			__(
				'One amount for the whole field, whichever option is chosen.',
				'blakol-configurator'
			)
		);
	}
	if (mode === 'flat') {
		parts.push(
			__(
				'Charged per item — multiplied by the cart quantity.',
				'blakol-configurator'
			)
		);
	}
	return parts.length > 0 ? parts.join(' ') : undefined;
}

/**
 * Text for the header badge: a short name of the mode, or null when the
 * field is not priced. Amounts are left out; the section shows them.
 *
 * @param pricing The field's stored pricing blob, or null for none.
 * @return The badge text, or null for no badge.
 */
export function pricingBadge(pricing: FieldPricing | null): string | null {
	const mode = pricing ? pricing.mode : 'none';
	switch (mode) {
		case 'none':
			return null;
		case 'flat':
			return __('Flat fee', 'blakol-configurator');
		case 'percentage':
			return __('Percentage', 'blakol-configurator');
		default:
			return addedPricingBadge(mode);
	}
}

export function PricingSection({
	field,
	onPatch,
}: PricingSectionProps): JSX.Element {
	const pricing: FieldPricing = field.pricing ?? DEFAULT_PRICING;
	const isChoice =
		CHOICE_TYPES.includes(field.type) ||
		!!fieldTypeTraits(field.type).choice;

	const setPricing = (next: Partial<FieldPricing>): void => {
		const merged: FieldPricing = { ...pricing, ...next };
		// On a mode change, drop what the new mode does not use, so old
		// values cannot show or charge later. Same as the server's
		// `PricingSanitizer::sanitize()`.
		if (next.mode !== undefined) {
			if (merged.mode === 'none') {
				merged.amount = 0;
			}
			merged.options = {};
			merged.amount = clampAmount(merged.amount, merged.mode);
		}
		// Store null only for a truly empty "none", which keeps the
		// unsaved-changes check accurate.
		if (
			merged.mode === 'none' &&
			merged.amount === 0 &&
			Object.keys(merged.options).length === 0
		) {
			onPatch({ pricing: null });
			return;
		}
		onPatch({ pricing: merged });
	};

	const modes: { value: string; label: string; disabled?: boolean }[] = [
		{ value: 'none', label: __('No price change', 'blakol-configurator') },
		{ value: 'flat', label: __('Flat fee', 'blakol-configurator') },
		{
			value: 'percentage',
			label: __('Percentage of base price', 'blakol-configurator'),
		},
	];
	// A mode saved elsewhere stays listed, disabled, so the picker matches
	// it; the server turns it into "none" on save.
	if (!FREE_MODES.includes(pricing.mode)) {
		modes.push({
			value: pricing.mode,
			label: pricingBadge(pricing) ?? pricing.mode,
			disabled: true,
		});
	}

	return (
		<SectionPanel
			title={__('Pricing', 'blakol-configurator')}
			badge={pricingBadge(field.pricing)}
			className="blakol-cfw-pricing"
		>
			<SelectControl
				label={__('Pricing mode', 'blakol-configurator')}
				value={pricing.mode}
				options={modes}
				onChange={(v: string) =>
					setPricing({ mode: v as FieldPricing['mode'] })
				}
				__next40pxDefaultSize
				__nextHasNoMarginBottom
			/>

			{(pricing.mode === 'flat' || pricing.mode === 'percentage') && (
				<AmountInput
					key={`${field.localId}-${pricing.mode}`}
					label={
						pricing.mode === 'percentage'
							? __('Percentage (%)', 'blakol-configurator')
							: __('Flat fee', 'blakol-configurator')
					}
					value={pricing.amount}
					min={amountFloor(pricing.mode)}
					onChange={(amount: number) => setPricing({ amount })}
					help={amountHelp(pricing.mode, isChoice)}
				/>
			)}
		</SectionPanel>
	);
}

export default PricingSection;
