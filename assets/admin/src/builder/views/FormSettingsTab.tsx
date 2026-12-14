/**
 * The FORM settings controls (the Settings tab).
 *
 * Presentational, with no store access: the host passes the current
 * `settings`, an `onChangeSettings(next)` callback that receives the full
 * next settings object, and the context (display mode, multistep and the
 * Options Panel defaults). Each host keeps its own draft and saves it.
 *
 * Other bundles add sections and step layouts through `../registry`.
 */

import {
	SelectControl,
	TextareaControl,
	TextControl,
} from '@wordpress/components';
import { __ } from '@wordpress/i18n';

import {
	addedStepLayouts,
	formSettingsSections,
	type FormSettingsSectionProps,
	type FormSettingsSlot,
	type StepLayoutChoice,
} from '../registry';

/** The step layouts the free storefront renders (`Modes/Multistep.js`). */
function ownStepLayouts(): StepLayoutChoice[] {
	return [
		{ value: 'tabs', label: __('Tabs', 'blakol-configurator') },
		{ value: 'accordion', label: __('Accordion', 'blakol-configurator') },
	];
}

/** Every step layout a FORM may be stored on: ours, then the added ones. */
function knownStepLayouts(): StepLayoutChoice[] {
	return [...ownStepLayouts(), ...addedStepLayouts()];
}

/**
 * Read the multistep layout from the FORM settings: the FORM's own
 * `multistep.layout`, then the Options Panel default, then `tabs`. A value
 * no known layout has is skipped.
 *
 * @param settings FORM settings JSON.
 * @param defaults Options Panel defaults for FORM settings.
 * @return The configured layout, or `tabs`.
 */
function readLayout(
	settings: Record<string, unknown>,
	defaults: Record<string, unknown>
): string {
	const known = knownStepLayouts().map((l) => l.value);
	const isLayout = (v: unknown): v is string =>
		typeof v === 'string' && known.includes(v);

	const formMs = settings.multistep;
	if (formMs && typeof formMs === 'object' && 'layout' in formMs) {
		const raw = (formMs as { layout?: unknown }).layout;
		if (isLayout(raw)) {
			return raw;
		}
	}
	const defMs = defaults.multistep;
	if (defMs && typeof defMs === 'object' && 'layout' in defMs) {
		const raw = (defMs as { layout?: unknown }).layout;
		if (isLayout(raw)) {
			return raw;
		}
	}
	return 'tabs';
}

/**
 * The step-layout options to render, each with a `disabled` flag.
 *
 * Only `tabs` is offered. The FORM's current layout is always included,
 * disabled when it is not `tabs`, so the control's value always matches an
 * option and a save does not silently change the layout.
 *
 * @param current The FORM's stored layout, always kept in the list.
 * @return SelectControl-ready options.
 */
function stepLayoutOptions(
	current: string
): { label: string; value: string; disabled: boolean }[] {
	const known = knownStepLayouts();
	const shown = known.filter((l) => l.value === 'tabs');
	if (current !== 'tabs') {
		shown.push(...known.filter((l) => l.value === current));
	}
	return shown.map((l) => ({ ...l, disabled: l.value !== 'tabs' }));
}

/**
 * The sections another bundle added at one place.
 *
 * @param props      The tab's props.
 * @param props.slot The place.
 */
function Sections({
	slot,
	...props
}: FormSettingsSectionProps & { slot: FormSettingsSlot }): JSX.Element {
	return (
		<>
			{formSettingsSections(slot).map((Section, i) => (
				<Section key={i} {...props} />
			))}
		</>
	);
}

/** Default FORM priority, the same as `Helpers\FormPriority::DEFAULT_PRIORITY`. */
const DEFAULT_FORM_PRIORITY = 10;

/** Inclusive priority bounds, the same as `Helpers\FormPriority::MIN`/`MAX`. */
const FORM_PRIORITY_MIN = 1;
const FORM_PRIORITY_MAX = 100;

/**
 * Read the FORM priority from the settings. When several FORMs match the
 * same product, the higher priority wins.
 *
 * It has no Options Panel default and only seeds new assignments; existing
 * assignment rows keep their own priority. A value outside
 * FORM_PRIORITY_MIN to FORM_PRIORITY_MAX falls back to DEFAULT_FORM_PRIORITY.
 *
 * @param settings FORM settings JSON.
 * @return The configured priority.
 */
function readFormPriority(settings: Record<string, unknown>): number {
	const raw = Number(settings.priority);
	if (
		Number.isFinite(raw) &&
		raw >= FORM_PRIORITY_MIN &&
		raw <= FORM_PRIORITY_MAX
	) {
		return Math.round(raw);
	}
	return DEFAULT_FORM_PRIORITY;
}

export type FormSettingsTabProps = FormSettingsSectionProps;

export function FormSettingsTab(props: FormSettingsTabProps): JSX.Element {
	const { settings, onChangeSettings, isMultistep, settingsDefaults } = props;
	// Small adapter: the JSX below reads `draft.settings` and writes through
	// `setDraft`, both backed by the props.
	const draft = { settings };
	const setDraft = (next: { settings: Record<string, unknown> }): void =>
		onChangeSettings(next.settings);

	return (
		<>
			<Sections slot="start" {...props} />
			<div className="blakol-cfw-settings">
				<TextControl
					label={__(
						'Add to cart button label',
						'blakol-configurator'
					)}
					help={__(
						'Replace the default “Add to cart” button text on products this FORM is assigned to. Leave blank to keep WooCommerce’s default.',
						'blakol-configurator'
					)}
					placeholder={__('Add to cart', 'blakol-configurator')}
					value={
						typeof draft.settings.add_to_cart_label === 'string'
							? draft.settings.add_to_cart_label
							: ''
					}
					onChange={(value: string) =>
						setDraft({
							...draft,
							settings: {
								...draft.settings,
								add_to_cart_label: value,
							},
						})
					}
					__next40pxDefaultSize
					__nextHasNoMarginBottom
				/>
				<Sections slot="labels" {...props} />
			</div>
			<div className="blakol-cfw-settings">
				<TextareaControl
					label={__('Cart badge HTML', 'blakol-configurator')}
					help={__(
						'Overrides the “Customized” chip on the cart line for this FORM only. Leave blank to inherit the site-wide badge from Configurator Settings → Cart & Checkout (and, if that is blank too, the built-in chip). HTML is allowed.',
						'blakol-configurator'
					)}
					rows={3}
					placeholder={
						typeof settingsDefaults.cart_badge_html === 'string' &&
						settingsDefaults.cart_badge_html !== ''
							? settingsDefaults.cart_badge_html
							: __(
									'Inherits the site-wide badge',
									'blakol-configurator'
								)
					}
					value={
						typeof draft.settings.cart_badge_html === 'string'
							? draft.settings.cart_badge_html
							: ''
					}
					onChange={(value: string) =>
						setDraft({
							...draft,
							settings: {
								...draft.settings,
								cart_badge_html: value,
							},
						})
					}
					__nextHasNoMarginBottom
				/>
			</div>
			<Sections slot="features" {...props} />
			<div className="blakol-cfw-settings">
				<TextControl
					label={__('FORM priority', 'blakol-configurator')}
					type="number"
					min={FORM_PRIORITY_MIN}
					max={FORM_PRIORITY_MAX}
					step={1}
					help={__(
						'When several FORMs match the same product, the higher priority wins. Sets the priority for assignments created from now on — existing assignments keep their own.',
						'blakol-configurator'
					)}
					value={String(readFormPriority(draft.settings))}
					onChange={(value: string) => {
						const next = Number(value);
						setDraft({
							...draft,
							settings: {
								...draft.settings,
								priority:
									Number.isFinite(next) &&
									next >= FORM_PRIORITY_MIN &&
									next <= FORM_PRIORITY_MAX
										? Math.round(next)
										: DEFAULT_FORM_PRIORITY,
							},
						});
					}}
					__next40pxDefaultSize
					__nextHasNoMarginBottom
				/>
			</div>
			{isMultistep && (
				<div className="blakol-cfw-settings">
					{/* SelectControl, because RadioControl can only disable the
					    whole group and a stored layout other than Tabs is shown
					    disabled on its own. */}
					<SelectControl
						label={__('Step layout', 'blakol-configurator')}
						help={__(
							'How the multistep wizard is presented on the product page.',
							'blakol-configurator'
						)}
						value={readLayout(draft.settings, settingsDefaults)}
						options={stepLayoutOptions(
							readLayout(draft.settings, settingsDefaults)
						)}
						__next40pxDefaultSize
						__nextHasNoMarginBottom
						onChange={(value: string) =>
							setDraft({
								...draft,
								settings: {
									...draft.settings,
									multistep: {
										...((draft.settings.multistep as Record<
											string,
											unknown
										>) ?? {}),
										layout: value,
									},
								},
							})
						}
					/>
					<Sections slot="multistep" {...props} />
				</div>
			)}
			<Sections slot="end" {...props} />
		</>
	);
}

export default FormSettingsTab;
