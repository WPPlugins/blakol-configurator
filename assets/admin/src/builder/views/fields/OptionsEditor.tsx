/**
 * Option editor for the choice field types (select, radio, checkbox_group,
 * multiselect): add, remove, edit and drag to reorder. Each option is one
 * box with its label and value; other bundles add to the box through
 * `../../registry` (`addOptionBoxSection()`).
 *
 * Always writes the `[{ value, label }]` shape; the PHP `HasOptions` trait
 * and JS `options.js` also read older shapes.
 *
 * Prices are stored separately in `pricing.options`, keyed by option value.
 * Every change goes through one `onChange` call so the caller can update
 * both together. Renaming a value moves its price entry; removing an option
 * drops it.
 */

import { Button, Notice, TextControl } from '@wordpress/components';
import { __ } from '@wordpress/i18n';

import { addedOptionBoxSections } from '../../registry';
import type { FieldPricing } from '../../types';
import { useDragReorder } from '../../useDragReorder';
import {
	type DefaultValue,
	DefaultMarker,
	isDefaultSelected,
	normalizeDefault,
	pruneDefault,
	rekeyDefault,
	toggleDefault,
} from './optionDefault';
import { type LayoutWidth, normalizeWidth } from './layoutWidth';
import { pruneOptionPricing, rekeyOptionPricing } from './optionPricing';

export interface OptionRow {
	value: string;
	label: string;
	/** Rich description HTML, kept through edits; absent means none. */
	description?: string;
	/** Responsive width, kept through edits; absent means full width. */
	layout_width?: LayoutWidth;
	/**
	 * A stored key this editor does not write; kept through
	 * `normalizeOptionRows` so an edit never drops it.
	 */
	branch_target?: string | null;
}

interface OptionsEditorProps {
	options: OptionRow[];
	/**
	 * Receives the next rows on every edit, plus `nextPricingOptions` and
	 * `nextDefault` when the edit also changed a price or the default, so
	 * options, pricing and `config.default` update together.
	 */
	onChange: (
		next: OptionRow[],
		nextPricingOptions?: FieldPricing['options'],
		nextDefault?: DefaultValue
	) => void;
	/** A note shown above the options (for a field that routes the flow). */
	notice?: string | null;
	/** The field's pricing, for the option box sections. Null for none. */
	pricing?: FieldPricing | null;
	/**
	 * Whether the options are real elements (`radio`, `checkbox_group`), not
	 * a native `<option>`, which can hold no extras. Defaults to false.
	 */
	optionExtras?: boolean;
	/**
	 * Current `config.default`, the preselected option value(s). `unknown`
	 * because it comes straight from the config; normalized against
	 * `multiple`.
	 */
	defaultValue?: unknown;
	/**
	 * Whether the field selects multiple values (`checkbox_group`,
	 * `multiselect`). Sets the default marker's look (checkbox or button)
	 * and the stored shape (array or string). Defaults to false.
	 */
	multiple?: boolean;
	/**
	 * Show the per-option "Default" marker. Defaults to false.
	 */
	showDefault?: boolean;
}

/**
 * Turn whatever is in `config.options` into a clean OptionRow[].
 *
 * @param raw The raw `config.options` value, in any accepted shape.
 */
export function normalizeOptionRows(raw: unknown): OptionRow[] {
	if (!Array.isArray(raw)) {
		return [];
	}
	const out: OptionRow[] = [];
	raw.forEach((o) => {
		if (o && typeof o === 'object' && 'value' in o) {
			const obj = o as {
				value: unknown;
				label?: unknown;
				branch_target?: unknown;
				description?: unknown;
				layout_width?: unknown;
			};
			const row: OptionRow = {
				value: String(obj.value),
				label:
					obj.label !== undefined
						? String(obj.label)
						: String(obj.value),
			};
			// Keep the description and width through edits and reorders.
			if (typeof obj.description === 'string' && obj.description !== '') {
				row.description = obj.description;
			}
			const width = normalizeWidth(obj.layout_width);
			if (width) {
				row.layout_width = width;
			}
			// Keep the stored key (a string or an explicit null).
			if (
				typeof obj.branch_target === 'string' &&
				obj.branch_target !== ''
			) {
				row.branch_target = obj.branch_target;
			} else if (obj.branch_target === null) {
				row.branch_target = null;
			}
			out.push(row);
		} else if (typeof o === 'string' || typeof o === 'number') {
			out.push({ value: String(o), label: String(o) });
		}
	});
	return out;
}

export function OptionsEditor({
	options,
	onChange,
	notice = null,
	pricing = null,
	optionExtras = false,
	defaultValue,
	multiple = false,
	showDefault = false,
}: OptionsEditorProps): JSX.Element {
	const def = normalizeDefault(defaultValue, multiple);
	// Index-based keys for drag and drop; fine, since the list is small and
	// rebuilt on every change.
	const keys = options.map((_, i) => `opt-${i}`);
	const { getItemProps, getHandleProps, draggingIndex, overIndex } =
		useDragReorder(keys, (order) => {
			const next = order.map(
				(k) => options[Number(k.replace('opt-', ''))]
			);
			onChange(next);
		});

	const patch = (index: number, part: Partial<OptionRow>): void => {
		const rows = options.map((o, i) =>
			i === index ? { ...o, ...part } : o
		);
		// Renaming a value carries its price entry and default marker along,
		// in one patch.
		const renamed = part.value !== undefined;
		const rekeyedPricing = renamed
			? rekeyOptionPricing(
					pricing,
					options[index].value,
					part.value as string
				)
			: undefined;
		const rekeyedDefault = renamed
			? rekeyDefault(def, options[index].value, part.value as string)
			: undefined;
		onChange(rows, rekeyedPricing, rekeyedDefault);
	};

	const remove = (index: number): void => {
		onChange(
			options.filter((_, i) => i !== index),
			pruneOptionPricing(pricing, options[index].value),
			pruneDefault(def, options[index].value)
		);
	};

	return (
		<div className="blakol-cfw-options">
			<span className="blakol-cfw-options__title">
				{__('Options', 'blakol-configurator')}
			</span>

			{options.length === 0 && (
				<p className="blakol-cfw-options__empty">
					{__(
						'No options yet — add at least one.',
						'blakol-configurator'
					)}
				</p>
			)}

			{notice && (
				<Notice status="info" isDismissible={false}>
					{notice}
				</Notice>
			)}

			{options.map((opt, index) => {
				const dp = getItemProps(index);
				const cls = [
					'blakol-cfw-options__row',
					draggingIndex === index ? 'is-dragging' : '',
					overIndex === index && draggingIndex !== index
						? 'is-drop-target'
						: '',
				]
					.filter(Boolean)
					.join(' ');
				return (
					<div key={`opt-${index}`} className={cls} {...dp}>
						<div className="blakol-cfw-options__row-bar">
							<span
								className="blakol-cfw-options__handle"
								aria-hidden="true"
								title={__(
									'Drag to reorder',
									'blakol-configurator'
								)}
								{...getHandleProps(index)}
							>
								⠿
							</span>
							<Button
								variant="tertiary"
								isDestructive
								onClick={() => remove(index)}
								aria-label={__(
									'Remove option',
									'blakol-configurator'
								)}
							>
								✕
							</Button>
							{showDefault && (
								<DefaultMarker
									selected={isDefaultSelected(def, opt.value)}
									multiple={multiple}
									onToggle={() =>
										onChange(
											options,
											undefined,
											toggleDefault(
												def,
												opt.value,
												multiple
											)
										)
									}
								/>
							)}
						</div>
						<TextControl
							label={__('Title', 'blakol-configurator')}
							placeholder={__('Title', 'blakol-configurator')}
							value={opt.label}
							onChange={(v: string) => patch(index, { label: v })}
							__next40pxDefaultSize
							__nextHasNoMarginBottom
						/>
						<TextControl
							label={__('Value', 'blakol-configurator')}
							placeholder={__('value', 'blakol-configurator')}
							value={opt.value}
							onChange={(v: string) => patch(index, { value: v })}
							__next40pxDefaultSize
							__nextHasNoMarginBottom
						/>
						{addedOptionBoxSections().map((Section, i) => (
							<Section
								key={i}
								option={opt}
								extras={optionExtras}
								pricing={pricing}
								onPatch={(part) => patch(index, part)}
								onPricingChange={(nextPricingOptions) =>
									onChange(options, nextPricingOptions)
								}
							/>
						))}
					</div>
				);
			})}

			<Button
				variant="secondary"
				onClick={() =>
					onChange([
						...options,
						{
							value: `option_${options.length + 1}`,
							label: '',
						},
					])
				}
				className="blakol-cfw-options__add"
			>
				{__('+ Add option', 'blakol-configurator')}
			</Button>
		</div>
	);
}

export default OptionsEditor;
