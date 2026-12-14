/**
 * The field editor panel.
 *
 * Common settings (label, key, placeholder, help, required) for every type,
 * plus a section per type: the options editor for choice fields, min/max/
 * step for number, min/max for date, a pattern for tel, a length limit and
 * "digits only" for text, the target folder for uploads, the checkbox
 * sub-label and the TinyMCE editor for html. Other bundles add sections,
 * field types' traits and wording through `../../registry`.
 *
 * Changes go to the draft through `onPatch`; the builder's Save button
 * persists them.
 */

import {
	Button,
	Notice,
	SelectControl,
	TextControl,
	ToggleControl,
} from '@wordpress/components';
import apiFetch from '@wordpress/api-fetch';
import { useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';

import {
	addedFieldSections,
	fieldTypeTraits,
	fileUploadNotice,
	optionRouterNotice,
	replacedConditionsSection,
	replacedPricingSection,
	type FieldSectionProps,
	type FieldSectionSlot,
} from '../../registry';
import type { FieldDraft, FieldPricing } from '../../types';
import { ConditionsSection } from './ConditionsSection';
import { HtmlContentEditor } from './HtmlContentEditor';
import { OptionsEditor, normalizeOptionRows } from './OptionsEditor';
import { PricingSection } from './PricingSection';

interface FieldConfigPanelProps {
	field: FieldDraft;
	onPatch: (patch: Partial<FieldDraft>) => void;
	onClose: () => void;
	onDelete: () => void;
}

// Choice types that share the option-list model, with OptionsEditor and
// per-option pricing; another bundle adds its own (`addFieldTypeTraits()`).
const CHOICE_TYPES = ['select', 'radio', 'checkbox_group'];

// Choice types that select more than one value. Sets the default marker's
// look (checkbox or button) and the shape of `config.default` (array or
// string).
const MULTI_CHOICE_TYPES = ['checkbox_group'];

/**
 * Whether a field type is edited with the shared options editor.
 *
 * @param type The field type.
 */
function isChoiceType(type: string): boolean {
	return CHOICE_TYPES.includes(type) || !!fieldTypeTraits(type).choice;
}

/**
 * Whether a choice field type selects more than one value.
 *
 * @param type The field type.
 */
function isMultiChoiceType(type: string): boolean {
	return (
		MULTI_CHOICE_TYPES.includes(type) ||
		'multiple' === fieldTypeTraits(type).choice
	);
}

/**
 * The types whose renderer puts `field.placeholder` on a control.
 *
 * A list of types that use it, not of types that don't, so a new type does
 * not get a Placeholder box that does nothing. Add a type here only once its
 * renderer reads the value.
 *
 * `select` is left out on purpose: its "placeholder" is the label of the
 * blank option, `config.placeholder`, which has its own control below.
 */
const PLACEHOLDER_TYPES = ['text', 'textarea', 'number', 'email', 'tel'];

/**
 * How a chosen date is displayed. Matches PHP `DateField::DISPLAY_FORMATS`,
 * the set the REST layer accepts.
 */
type DateDisplayFormat =
	| 'site'
	| 'Y-m-d'
	| 'd.m.Y'
	| 'd/m/Y'
	| 'm/d/Y'
	| 'j F Y';

// The visual choice types have a width and description per option.
const PER_OPTION_EXTRAS_TYPES = ['radio', 'checkbox_group'];

/**
 * Shallow-merge a key into the field's config blob.
 *
 * @param field The draft being edited.
 * @param key   Config key to set.
 * @param val   New value for the key.
 */
export function configPatch(
	field: FieldDraft,
	key: string,
	val: unknown
): Partial<FieldDraft> {
	return { config: { ...field.config, [key]: val } };
}

/**
 * Patch for an options-editor change. The rows go into `config.options`;
 * a changed per-option price or default goes into the same patch, because
 * two separate `onPatch` calls would each rebuild `config` from the old
 * draft and overwrite each other.
 *
 * @param field       The draft being edited.
 * @param rows        Next option rows.
 * @param nextPricing Next `pricing.options` map, when the gesture changed it.
 * @param nextDefault Next `config.default`, when the gesture changed it.
 */
export function optionsPatch(
	field: FieldDraft,
	rows: unknown,
	nextPricing?: FieldPricing['options'],
	nextDefault?: unknown
): Partial<FieldDraft> {
	const config: Record<string, unknown> = { ...field.config, options: rows };
	if (nextDefault !== undefined) {
		config.default = nextDefault;
	}
	const patch: Partial<FieldDraft> = { config };
	if (nextPricing !== undefined && field.pricing) {
		patch.pricing = { ...field.pricing, options: nextPricing };
	}
	return patch;
}

/**
 * How a chosen date reads back in the cart, the order and a summary.
 *
 * @param props         Component props.
 * @param props.field   The draft being edited.
 * @param props.onPatch Writes a change to the draft.
 */
export function DateDisplayFormatControl({
	field,
	onPatch,
}: FieldSectionProps): JSX.Element {
	const cfg = field.config ?? {};
	return (
		<SelectControl
			label={__('Display format', 'blakol-configurator')}
			help={__(
				'How a chosen date reads back in the cart, the order and a summary. It does not change the picker — that always follows the shopper’s own browser. What gets stored is the ISO date the picker submits, whatever you choose here.',
				'blakol-configurator'
			)}
			value={String(cfg.display_format ?? 'site') as DateDisplayFormat}
			options={[
				{
					label: __('Site default', 'blakol-configurator'),
					value: 'site',
				},
				{ label: '2026-09-06', value: 'Y-m-d' },
				{ label: '06.09.2026', value: 'd.m.Y' },
				{ label: '06/09/2026', value: 'd/m/Y' },
				{ label: '09/06/2026', value: 'm/d/Y' },
				{
					// Translated, so the author reads the example in
					// the same words the shopper will see.
					label: __('6 September 2026', 'blakol-configurator'),
					value: 'j F Y',
				},
			]}
			onChange={(v: DateDisplayFormat) =>
				onPatch(configPatch(field, 'display_format', v))
			}
			__next40pxDefaultSize
			__nextHasNoMarginBottom
		/>
	);
}

/**
 * An upload field's target folder, with a writability check.
 *
 * @param props         Component props.
 * @param props.field   The draft being edited.
 * @param props.onPatch Writes a change to the draft.
 */
export function UploadDirControl({
	field,
	onPatch,
}: FieldSectionProps): JSX.Element {
	const cfg = field.config ?? {};
	// "Check now" calls the admin-only `/upload-check`, which resolves the
	// same folder uploads go to, creates and protects it, and writes and
	// deletes a test file. Reset when the folder is edited, so an old result
	// does not linger.
	const [uploadCheck, setUploadCheck] = useState<{
		state: 'idle' | 'checking' | 'ok' | 'fail';
		message: string;
	}>({ state: 'idle', message: '' });

	const runUploadCheck = (): void => {
		setUploadCheck({ state: 'checking', message: '' });
		apiFetch<{ writable: boolean; path: string; message: string }>({
			path: `/blakol-cfw/v1/upload-check?dir=${encodeURIComponent(
				String(cfg.upload_dir ?? '')
			)}`,
		})
			.then((res) =>
				setUploadCheck({
					state: res && res.writable ? 'ok' : 'fail',
					message: (res && res.message) || '',
				})
			)
			.catch(() =>
				setUploadCheck({
					state: 'fail',
					message: __(
						'The writability check could not run. Please try again.',
						'blakol-configurator'
					),
				})
			);
	};

	return (
		<div className="blakol-cfw-fieldcfg__uploaddir">
			<TextControl
				label={__('Target folder', 'blakol-configurator')}
				value={String(cfg.upload_dir ?? '')}
				onChange={(v: string) => {
					onPatch(configPatch(field, 'upload_dir', v));
					if (uploadCheck.state !== 'idle') {
						setUploadCheck({ state: 'idle', message: '' });
					}
				}}
				help={__(
					'Optional. Organises uploads under uploads/blakol-configurator/<folder>/ (letters, numbers, dashes — it can’t leave that folder). Leave blank to use the default folder.',
					'blakol-configurator'
				)}
				__next40pxDefaultSize
				__nextHasNoMarginBottom
			/>
			<Button
				variant="secondary"
				onClick={runUploadCheck}
				isBusy={uploadCheck.state === 'checking'}
				disabled={uploadCheck.state === 'checking'}
			>
				{__('Check folder is writable', 'blakol-configurator')}
			</Button>
			{uploadCheck.state === 'ok' && (
				<Notice status="success" isDismissible={false}>
					{uploadCheck.message}
				</Notice>
			)}
			{uploadCheck.state === 'fail' && (
				<Notice status="error" isDismissible={false}>
					{uploadCheck.message}
				</Notice>
			)}
		</div>
	);
}

/**
 * The sections another bundle added at one place.
 *
 * @param props      The field and its writer.
 * @param props.slot The place.
 */
function Sections({
	slot,
	...props
}: FieldSectionProps & { slot: FieldSectionSlot }): JSX.Element {
	return (
		<>
			{addedFieldSections(slot).map((Section, i) => (
				<Section key={i} {...props} />
			))}
		</>
	);
}

export function FieldConfigPanel({
	field,
	onPatch,
	onClose,
	onDelete,
}: FieldConfigPanelProps): JSX.Element {
	const cfg = field.config ?? {};
	const isHtml = field.type === 'html';
	const isSeparator = field.type === 'separator';
	const traits = fieldTypeTraits(field.type);
	// Display-only fields collect nothing: no placeholder, help, required or
	// pricing.
	const isValueless = isHtml || isSeparator || !!traits.valueless;
	// A field with a value the shopper never sees: help text and "required"
	// mean nothing for it.
	const isHidden = !!traits.hidden;
	// Which visibility switches matter for this type. Cart and order: only
	// types that leave a row there (hidden fields do, display-only ones do
	// not). Label: only types that draw their field label (not hidden, and
	// display-only types draw their own heading).
	const hasOrderRow = !isValueless;
	const drawsLabel = !isValueless && !isHidden;
	const isFile = field.type === 'file';

	// A field whose options route the flow shows a note and no default.
	const routeNotice = optionRouterNotice(field);
	const isRouter = routeNotice !== null;
	const Pricing = replacedPricingSection() ?? PricingSection;
	const Conditions = replacedConditionsSection() ?? ConditionsSection;

	return (
		<div className="blakol-cfw-fieldcfg">
			<div className="blakol-cfw-fieldcfg__head">
				<strong>{__('Field settings', 'blakol-configurator')}</strong>
				<Button
					variant="tertiary"
					onClick={onClose}
					aria-label={__('Close', 'blakol-configurator')}
				>
					✕
				</Button>
			</div>

			<TextControl
				label={__('Label', 'blakol-configurator')}
				value={field.label}
				onChange={(v: string) => onPatch({ label: v })}
				help={
					// eslint-disable-next-line no-nested-ternary
					isHidden
						? __(
								'Names the row in the cart and on the order. The shopper never sees the field itself.',
								'blakol-configurator'
							)
						: isValueless
							? __(
									'Optional admin-only label shown in the builder only — not on the product page.',
									'blakol-configurator'
								)
							: undefined
				}
				__next40pxDefaultSize
				__nextHasNoMarginBottom
			/>

			<TextControl
				label={__('Field key', 'blakol-configurator')}
				value={field.key}
				onChange={(v: string) => onPatch({ key: v })}
				help={__(
					'Developer-facing identifier, unique per FORM. Used in hooks and conditional logic.',
					'blakol-configurator'
				)}
				__next40pxDefaultSize
				__nextHasNoMarginBottom
			/>

			{!isValueless && !isHidden && (
				<>
					{PLACEHOLDER_TYPES.includes(field.type) && (
						<TextControl
							label={__('Placeholder', 'blakol-configurator')}
							value={field.placeholder}
							onChange={(v: string) =>
								onPatch({ placeholder: v })
							}
							__next40pxDefaultSize
							__nextHasNoMarginBottom
						/>
					)}

					<TextControl
						label={__('Help text', 'blakol-configurator')}
						value={field.helpText}
						onChange={(v: string) => onPatch({ helpText: v })}
						__next40pxDefaultSize
						__nextHasNoMarginBottom
					/>

					<ToggleControl
						label={__('Required', 'blakol-configurator')}
						checked={field.required}
						onChange={(v: boolean) => onPatch({ required: v })}
						__nextHasNoMarginBottom
					/>
				</>
			)}

			{/* Whether the customer's copy of the order shows this field.
			    Off still records the value on the order, visible to the
			    shop owner only. */}
			{hasOrderRow && (
				<ToggleControl
					label={__(
						"Show on the customer's order",
						'blakol-configurator'
					)}
					checked={cfg.show_in_order !== false}
					onChange={(v: boolean) =>
						onPatch(configPatch(field, 'show_in_order', v))
					}
					help={__(
						"When ON, the field appears on the customer's order email, the order-received page and My Account — with its price contribution (always shown, even when it is zero). When OFF, only you see it: the row still reaches the order, marked “not shown to the customer” on the order screen and in your own new-order email. Nothing the shopper filled in is ever discarded. The cart and the checkout summary are governed separately.",
						'blakol-configurator'
					)}
					__nextHasNoMarginBottom
				/>
			)}

			{/* The cart counterpart of the order toggle: the cart rows, the
			    checkout summary and the "View details" list. Independent of
			    the order toggle, since a field can be noise in the cart yet
			    needed on the order. */}
			{hasOrderRow && (
				<ToggleControl
					label={__('Show in cart summary', 'blakol-configurator')}
					checked={cfg.show_in_cart !== false}
					onChange={(v: boolean) =>
						onPatch(configPatch(field, 'show_in_cart', v))
					}
					help={__(
						'When ON, the field is listed under the cart line, in the checkout summary, and in the "View details" popup. Turn OFF to keep it out of the way at checkout — the field still applies its price, and still reaches the order either way. The price breakdown always stays complete, so its rows keep adding up to the total.',
						'blakol-configurator'
					)}
					__nextHasNoMarginBottom
				/>
			)}

			{/* Label visibility, on by default. Off hides the label on the
			    product page only; the builder still shows it and screen
			    readers still announce it. */}
			{drawsLabel && (
				<ToggleControl
					label={__('Show label on form', 'blakol-configurator')}
					checked={cfg.show_label !== false}
					onChange={(v: boolean) =>
						onPatch(configPatch(field, 'show_label', v))
					}
					help={__(
						'When ON, the field label is shown above the field on the product page. Turn OFF to hide it there (e.g. when the step name already says it) — the label still shows in the builder and is still read by screen readers.',
						'blakol-configurator'
					)}
					__nextHasNoMarginBottom
				/>
			)}

			<Sections slot="layout" field={field} onPatch={onPatch} />

			{/* ---- type-specific ---- */}

			{'checkbox_group' === field.type && (
				<SelectControl
					label={__('Layout', 'blakol-configurator')}
					help={__(
						'One option per line, or flowing across and wrapping. Inline suits short options; rows suit sentences. Ignored when the options carry their own widths.',
						'blakol-configurator'
					)}
					value={String(cfg.layout ?? 'rows') as 'rows' | 'inline'}
					options={[
						{
							label: __('One per row', 'blakol-configurator'),
							value: 'rows',
						},
						{
							label: __('Inline', 'blakol-configurator'),
							value: 'inline',
						},
					]}
					onChange={(v: 'rows' | 'inline') =>
						onPatch(configPatch(field, 'layout', v))
					}
					__next40pxDefaultSize
					__nextHasNoMarginBottom
				/>
			)}

			{'date' === field.type && (
				<DateDisplayFormatControl field={field} onPatch={onPatch} />
			)}

			{isChoiceType(field.type) && (
				<>
					<Sections slot="choices" field={field} onPatch={onPatch} />
					{field.type === 'radio' && (
						<ToggleControl
							label={__(
								'Allow deselecting',
								'blakol-configurator'
							)}
							checked={!!cfg.allow_deselect}
							onChange={(v: boolean) =>
								onPatch(configPatch(field, 'allow_deselect', v))
							}
							help={__(
								'Let the buyer clear their choice by clicking the selected option again.',
								'blakol-configurator'
							)}
							__nextHasNoMarginBottom
						/>
					)}
					{field.type === 'radio' && (
						<ToggleControl
							label={__(
								'Segmented (inline) style',
								'blakol-configurator'
							)}
							checked={!!cfg.segmented}
							onChange={(v: boolean) =>
								onPatch(configPatch(field, 'segmented', v))
							}
							help={__(
								'Render the options as one connected toggle pill (equal segments, active one filled) — best for 2–3 short options.',
								'blakol-configurator'
							)}
							__nextHasNoMarginBottom
						/>
					)}
					<OptionsEditor
						options={normalizeOptionRows(cfg.options)}
						onChange={(next, nextPricing, nextDefault) =>
							onPatch(
								optionsPatch(
									field,
									next,
									nextPricing,
									nextDefault
								)
							)
						}
						notice={routeNotice}
						pricing={field.pricing}
						optionExtras={PER_OPTION_EXTRAS_TYPES.includes(
							field.type
						)}
						defaultValue={cfg.default}
						multiple={isMultiChoiceType(field.type)}
						showDefault={!isRouter}
					/>
				</>
			)}

			{field.type === 'select' && (
				<TextControl
					label={__('Placeholder option', 'blakol-configurator')}
					value={String(cfg.placeholder ?? '')}
					onChange={(v: string) =>
						onPatch(configPatch(field, 'placeholder', v))
					}
					help={__(
						'Shown as the empty first choice.',
						'blakol-configurator'
					)}
					__next40pxDefaultSize
					__nextHasNoMarginBottom
				/>
			)}

			{field.type === 'checkbox' && (
				<TextControl
					label={__('Checkbox label', 'blakol-configurator')}
					value={String(cfg.checkbox_label ?? '')}
					onChange={(v: string) =>
						onPatch(configPatch(field, 'checkbox_label', v))
					}
					help={__(
						'Text shown beside the box (e.g. “I accept the terms”).',
						'blakol-configurator'
					)}
					__next40pxDefaultSize
					__nextHasNoMarginBottom
				/>
			)}

			{/* Text and Textarea, the two types with a `max_length`. */}
			{(field.type === 'text' || field.type === 'textarea') && (
				<TextControl
					type="number"
					label={__('Max length', 'blakol-configurator')}
					value={String(cfg.max_length ?? 0)}
					onChange={(v: string) =>
						onPatch(
							configPatch(
								field,
								'max_length',
								Math.max(0, Number(v) || 0)
							)
						)
					}
					// 0 is not "no limit": every text box stops at the built-in
					// 10,000 characters, which a larger number here raises.
					help={__(
						'0 = up to 10,000 characters (the built-in limit). Set a number to allow less — or more.',
						'blakol-configurator'
					)}
					__next40pxDefaultSize
					__nextHasNoMarginBottom
				/>
			)}

			{/* For an order number or a code: digits, but not a quantity.
			    The Number field has arrows and stores "00123" as 123; this
			    keeps a text box. */}
			{field.type === 'text' && (
				<ToggleControl
					label={__('Digits only', 'blakol-configurator')}
					checked={!!cfg.digits_only}
					onChange={(v: boolean) =>
						onPatch(configPatch(field, 'digits_only', v))
					}
					help={__(
						'The shopper can type only the digits 0–9: letters, spaces and signs do not appear. Phones show the number keypad, and there are no up/down arrows. Leading zeros are kept. Use it for an order number or a code; for an amount or a quantity, use the Number field.',
						'blakol-configurator'
					)}
					__nextHasNoMarginBottom
				/>
			)}

			{field.type === 'number' && (
				<div className="blakol-cfw-fieldcfg__row3">
					<TextControl
						type="number"
						label={__('Min', 'blakol-configurator')}
						value={
							cfg.min === null || cfg.min === undefined
								? ''
								: String(cfg.min)
						}
						onChange={(v: string) =>
							onPatch(
								configPatch(
									field,
									'min',
									v === '' ? null : Number(v)
								)
							)
						}
						__next40pxDefaultSize
						__nextHasNoMarginBottom
					/>
					<TextControl
						type="number"
						label={__('Max', 'blakol-configurator')}
						value={
							cfg.max === null || cfg.max === undefined
								? ''
								: String(cfg.max)
						}
						onChange={(v: string) =>
							onPatch(
								configPatch(
									field,
									'max',
									v === '' ? null : Number(v)
								)
							)
						}
						__next40pxDefaultSize
						__nextHasNoMarginBottom
					/>
					<TextControl
						type="number"
						label={__('Step', 'blakol-configurator')}
						value={String(cfg.step ?? 1)}
						onChange={(v: string) =>
							onPatch(configPatch(field, 'step', Number(v) || 1))
						}
						__next40pxDefaultSize
						__nextHasNoMarginBottom
					/>
				</div>
			)}

			{field.type === 'date' && (
				<>
					<p className="blakol-cfw-fieldcfg__hint">
						{__(
							'The range this field accepts. Leave a box empty for no limit. Enforced on the server as well as in the picker, so a scripted or stale submission cannot slip a date past it.',
							'blakol-configurator'
						)}
					</p>
					<div className="blakol-cfw-fieldcfg__row2">
						<TextControl
							type="date"
							label={__('Earliest', 'blakol-configurator')}
							value={String(cfg.min ?? '')}
							onChange={(v: string) =>
								onPatch(configPatch(field, 'min', v))
							}
							__next40pxDefaultSize
							__nextHasNoMarginBottom
						/>
						<TextControl
							type="date"
							label={__('Latest', 'blakol-configurator')}
							value={String(cfg.max ?? '')}
							onChange={(v: string) =>
								onPatch(configPatch(field, 'max', v))
							}
							__next40pxDefaultSize
							__nextHasNoMarginBottom
						/>
					</div>
				</>
			)}

			{field.type === 'tel' && (
				<TextControl
					label={__('Pattern (regex)', 'blakol-configurator')}
					value={String(cfg.pattern ?? '')}
					onChange={(v: string) =>
						onPatch(configPatch(field, 'pattern', v))
					}
					help={__(
						'Optional HTML5 pattern, e.g. \\d{6,} for at least 6 digits. Leave blank for no constraint.',
						'blakol-configurator'
					)}
					__next40pxDefaultSize
					__nextHasNoMarginBottom
				/>
			)}

			<Sections slot="type" field={field} onPatch={onPatch} />

			{isSeparator && (
				<>
					<TextControl
						label={__('Divider label', 'blakol-configurator')}
						value={String(cfg.label ?? '')}
						onChange={(v: string) =>
							onPatch(configPatch(field, 'label', v))
						}
						help={__(
							'Optional text shown centred on the divider. Leave blank for a plain line.',
							'blakol-configurator'
						)}
						__next40pxDefaultSize
						__nextHasNoMarginBottom
					/>
					<SelectControl
						label={__('Style', 'blakol-configurator')}
						value={cfg.variant === 'space' ? 'space' : 'line'}
						options={[
							{
								value: 'line',
								label: __('Line', 'blakol-configurator'),
							},
							{
								value: 'space',
								label: __('Space', 'blakol-configurator'),
							},
						]}
						onChange={(v: string) =>
							onPatch(configPatch(field, 'variant', v))
						}
						help={__(
							'“Line” draws a horizontal rule; “Space” adds vertical spacing only (styled by your theme).',
							'blakol-configurator'
						)}
						__next40pxDefaultSize
						__nextHasNoMarginBottom
					/>
					<TextControl
						label={__('CSS class', 'blakol-configurator')}
						value={String(cfg.class ?? '')}
						onChange={(v: string) =>
							onPatch(configPatch(field, 'class', v))
						}
						help={__(
							'Optional extra class(es) for theming the divider.',
							'blakol-configurator'
						)}
						__next40pxDefaultSize
						__nextHasNoMarginBottom
					/>
				</>
			)}

			{isFile && (
				<>
					<UploadDirControl field={field} onPatch={onPatch} />
					<Notice status="info" isDismissible={false}>
						{fileUploadNotice() ??
							__(
								'Images only (JPG, PNG, GIF, WebP), up to the largest upload your site allows (WordPress shows it under Media → Add New).',
								'blakol-configurator'
							)}
					</Notice>
				</>
			)}

			{isHtml && (
				<HtmlContentEditor
					value={String(cfg.content ?? '')}
					onChange={(html) =>
						onPatch(configPatch(field, 'content', html))
					}
				/>
			)}

			{/* Display-only fields collect no value, so they have no pricing. */}
			{!isValueless && <Pricing field={field} onPatch={onPatch} />}

			{/* Conditional logic applies to every type, display-only ones
			    included. */}
			<Conditions field={field} onPatch={onPatch} />

			<div className="blakol-cfw-fieldcfg__foot">
				<Button variant="tertiary" isDestructive onClick={onDelete}>
					{__('Delete field', 'blakol-configurator')}
				</Button>
			</div>
		</div>
	);
}

export default FieldConfigPanel;
