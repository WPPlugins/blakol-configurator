/**
 * The global Settings page: Display, Multistep, Cart & Checkout, Pricing and
 * Advanced tabs, plus whatever another bundle adds through `./registry`.
 *
 * A `?tab=<name>` query argument opens that tab first. Each row reads the boot
 * values and writes to a flat `dirty` map keyed by setting id; Save posts that
 * map to `blakol-cfw/v1/settings`, where `SettingsKeys` sanitizes every value.
 * Local state is enough for this page, so it uses no data store.
 */

import apiFetch from '@wordpress/api-fetch';
import {
	Button,
	Notice,
	RangeControl,
	SelectControl,
	Spinner,
	TabPanel,
	TextareaControl,
	TextControl,
	ToggleControl,
} from '@wordpress/components';
import { useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';

// The display-mode allowlist shared with the builder's pickers.
import {
	optionsFor,
	placeTabs,
	sectionsFor,
	type SettingOption,
	type SettingsBoot,
	type SettingsTabProps,
} from './registry';

/**
 * Value unions for each SelectControl, so the `unknown` from `valueOf()` can
 * be cast to the type SelectControl infers from its options. They match the
 * sets in PHP `Settings\SettingsKeys::all()`.
 */
type CurrencyPosValue = 'left' | 'right' | 'left_space' | 'right_space';
type CartSummaryDisplayValue = 'modal' | 'inline';
type CartSummaryColumnsValue = '1' | '2';
type CartSummaryLabelPositionValue = 'beside' | 'above';

declare global {
	interface Window {
		blakolCfwSettings: SettingsBoot;
	}
}

/**
 * Read a value from the boot values by dot path.
 * @param source
 * @param path
 */
function readPath(source: Record<string, unknown>, path: string): unknown {
	let cursor: unknown = source;
	for (const segment of path.split('.')) {
		if (!cursor || typeof cursor !== 'object') {
			return undefined;
		}
		cursor = (cursor as Record<string, unknown>)[segment];
	}
	return cursor;
}

/**
 * The tab to open first: the one named by `?tab=<name>` when it exists, else
 * Display. The builder's Address field links here with `&tab=integrations`.
 *
 * @param names Every tab name on the page.
 * @return The tab name to open.
 */
function requestedTabName(names: string[]): string {
	const requested = new URLSearchParams(window.location.search).get('tab');
	return requested && names.includes(requested) ? requested : 'display';
}

// No `apiFetch.use(...)` setup: the enqueued `wp-api-fetch` script already
// adds the nonce and root URL middlewares, so absolute paths such as
// `/blakol-cfw/v1/settings` work as they are.

/**
 * What every tab renderer needs from the page.
 *
 * The tab renderers must stay at module scope. Declared inside
 * `SettingsPage`, they would be new component types on every render, and
 * each keystroke would remount the tab and lose the focused input.
 */
type TabProps = SettingsTabProps;

/**
 * The choices of a setting's select: the page's own, then the added ones.
 * A stored value none of them has is kept as a disabled choice, so saving
 * never rewrites it.
 *
 * @param own       The page's own choices.
 * @param settingId The setting id.
 * @param boot      The boot data.
 * @param stored    The stored value.
 * @return Every choice.
 */
function withAddedOptions(
	own: SettingOption[],
	settingId: string,
	boot: SettingsBoot,
	stored: string
): SettingOption[] {
	const all = [...own, ...optionsFor(settingId, boot)];
	if (!all.some((o) => o.value === stored)) {
		all.push({ label: stored, value: stored, disabled: true });
	}
	return all;
}

/**
 * The sections another bundle added to a tab at one position.
 *
 * @param props     The tab's props.
 * @param props.tab The tab's name.
 * @param props.at  `start` or `end`.
 */
function Sections({
	tab,
	at,
	...props
}: TabProps & { tab: string; at: 'start' | 'end' }): JSX.Element {
	return (
		<>
			{sectionsFor(tab, at).map((Section, i) => (
				<Section key={i} {...props} />
			))}
		</>
	);
}

// --- per-tab renderers -----------------------------------------------

function DisplayTab({ boot, valueOf, update }: TabProps): JSX.Element {
	const storedMode = String(valueOf('default_display_mode') ?? 'embedded');

	// `multistep` is listed only when stored: the server still accepts it,
	// though multistep is now a per-FORM toggle rather than a display mode.
	const modeOptions = withAddedOptions(
		[
			{
				label: __('Embedded (in product page)', 'blakol-configurator'),
				value: 'embedded',
			},
			{
				label: __('Multistep wizard', 'blakol-configurator'),
				value: 'multistep',
				onlyWhenStored: true,
			},
		],
		'default_display_mode',
		boot,
		storedMode
	)
		.filter((o) => !o.onlyWhenStored || o.value === storedMode)
		.map(({ onlyWhenStored, ...o }) => o);

	return (
		<SelectControl
			label={__('Default display mode', 'blakol-configurator')}
			help={__(
				'New FORMs are created with this display mode by default. Existing FORMs are unaffected.',
				'blakol-configurator'
			)}
			value={storedMode}
			options={modeOptions}
			onChange={(v: string) => update('default_display_mode', v)}
			__next40pxDefaultSize
			__nextHasNoMarginBottom
		/>
	);
}

function MultistepTab({ boot, valueOf, update }: TabProps): JSX.Element {
	const storedLayout = String(valueOf('default_multistep_layout') ?? 'tabs');

	// Only Tabs is offered. A stored layout stays listed, disabled, so saving
	// never rewrites it.
	const layoutOptions = withAddedOptions(
		[
			{ label: __('Tabs', 'blakol-configurator'), value: 'tabs' },
			{
				label: __('Accordion', 'blakol-configurator'),
				value: 'accordion',
			},
		],
		'default_multistep_layout',
		boot,
		storedLayout
	)
		.filter((o) => o.value === 'tabs' || o.value === storedLayout)
		.map((o) => ({ ...o, disabled: o.value !== 'tabs' }));

	return (
		<SelectControl
			label={__('Default step layout', 'blakol-configurator')}
			help={__(
				'How a multistep wizard is rendered by default.',
				'blakol-configurator'
			)}
			value={storedLayout}
			options={layoutOptions}
			onChange={(v: string) => update('default_multistep_layout', v)}
			__next40pxDefaultSize
			__nextHasNoMarginBottom
		/>
	);
}

function CartTab({ valueOf, update }: TabProps): JSX.Element {
	// The heading, columns, label position and prices rows apply to the
	// inline layout only, so the popup layout shows a hint in their place.
	const inlineSummary =
		String(valueOf('cart_summary_display') ?? 'modal') === 'inline';
	return (
		<>
			<ToggleControl
				label={__(
					'Show customization details in the cart',
					'blakol-configurator'
				)}
				help={__(
					'The “Customized” badge and the link to the details on a configured cart line. Off: the line shows nothing extra — no badge, no link, and no list of selections.',
					'blakol-configurator'
				)}
				checked={valueOf('cart_details_in_cart') !== false}
				onChange={(v) => update('cart_details_in_cart', v)}
				__nextHasNoMarginBottom
			/>
			<ToggleControl
				label={__(
					'Show customization details at checkout',
					'blakol-configurator'
				)}
				help={__(
					'The same badge and link in the checkout order summary. Turn this off for a clean summary while keeping the full detail in the cart.',
					'blakol-configurator'
				)}
				checked={valueOf('cart_details_in_checkout') !== false}
				onChange={(v) => update('cart_details_in_checkout', v)}
				__nextHasNoMarginBottom
			/>
			<TextareaControl
				label={__('Cart badge HTML', 'blakol-configurator')}
				help={__(
					'Replaces the built-in “Customized” chip on a configured cart line. Leave blank to keep it. HTML is allowed, so you can use your own wording, an icon, or a styled pill — the plugin drops its own chip styling whenever you set this, so nothing fights your markup. A single FORM can override this in its own Settings tab.',
					'blakol-configurator'
				)}
				rows={3}
				placeholder='<span class="my-badge">Made to order</span>'
				value={String(valueOf('default_cart_badge_html') ?? '')}
				onChange={(v: string) => update('default_cart_badge_html', v)}
				__nextHasNoMarginBottom
			/>
			<SelectControl
				label={__('How the details are shown', 'blakol-configurator')}
				help={__(
					'“Popup” opens the details in a window over the page. “Inline” expands them underneath the cart line instead, with no popup — closer to a printed order summary.',
					'blakol-configurator'
				)}
				value={
					String(
						valueOf('cart_summary_display') ?? 'modal'
					) as CartSummaryDisplayValue
				}
				options={[
					{
						label: __('Popup window', 'blakol-configurator'),
						value: 'modal',
					},
					{
						label: __(
							'Inline, expands in place',
							'blakol-configurator'
						),
						value: 'inline',
					},
				]}
				onChange={(v: CartSummaryDisplayValue) =>
					update('cart_summary_display', v)
				}
				__next40pxDefaultSize
				__nextHasNoMarginBottom
			/>
			<TextareaControl
				label={__('Link text for the details', 'blakol-configurator')}
				help={__(
					'The wording on the link that shows the details. Leave blank for the built-in text — “View details” for a popup, “Show build details” / “Hide build details” for the inline layout. HTML is allowed. Note that if you set your own wording it stays the same when the details are open.',
					'blakol-configurator'
				)}
				rows={2}
				placeholder={__('Show build details', 'blakol-configurator')}
				value={String(valueOf('cart_summary_toggle_html') ?? '')}
				onChange={(v: string) => update('cart_summary_toggle_html', v)}
				__nextHasNoMarginBottom
			/>
			{inlineSummary ? (
				<>
					<TextareaControl
						label={__(
							'Heading above the details',
							'blakol-configurator'
						)}
						help={__(
							'Shown at the top of the expanded details. Leave blank for the built-in “Your build”. HTML is allowed.',
							'blakol-configurator'
						)}
						rows={2}
						placeholder={__('Your build', 'blakol-configurator')}
						value={String(valueOf('cart_summary_title_html') ?? '')}
						onChange={(v: string) =>
							update('cart_summary_title_html', v)
						}
						__nextHasNoMarginBottom
					/>
					<SelectControl
						label={__('Columns on desktop', 'blakol-configurator')}
						help={__(
							'How many label-and-value pairs sit side by side on a wide screen. Narrow screens always use one column. Prices, when shown, always use one column.',
							'blakol-configurator'
						)}
						value={
							String(
								valueOf('cart_summary_columns') ?? '1'
							) as CartSummaryColumnsValue
						}
						options={[
							{
								label: __('One column', 'blakol-configurator'),
								value: '1',
							},
							{
								label: __('Two columns', 'blakol-configurator'),
								value: '2',
							},
						]}
						onChange={(v: CartSummaryColumnsValue) =>
							update('cart_summary_columns', v)
						}
						__next40pxDefaultSize
						__nextHasNoMarginBottom
					/>
					<SelectControl
						label={__('Label position', 'blakol-configurator')}
						help={__(
							'“Beside the value” puts each label and its answer on one line. “Above the value” stacks them, so each answer takes less width and two columns stay easy to read.',
							'blakol-configurator'
						)}
						value={
							String(
								valueOf('cart_summary_label_position') ??
									'beside'
							) as CartSummaryLabelPositionValue
						}
						options={[
							{
								label: __(
									'Beside the value',
									'blakol-configurator'
								),
								value: 'beside',
							},
							{
								label: __(
									'Above the value',
									'blakol-configurator'
								),
								value: 'above',
							},
						]}
						onChange={(v: CartSummaryLabelPositionValue) =>
							update('cart_summary_label_position', v)
						}
						__next40pxDefaultSize
						__nextHasNoMarginBottom
					/>
					<ToggleControl
						label={__(
							'Show prices in the inline details',
							'blakol-configurator'
						)}
						help={__(
							'Off by default: the panel lists the choices only. Turn it on to add what each choice cost and a total. The popup layout always shows prices.',
							'blakol-configurator'
						)}
						checked={valueOf('cart_summary_show_prices') === true}
						onChange={(v) => update('cart_summary_show_prices', v)}
						__nextHasNoMarginBottom
					/>
				</>
			) : (
				<p className="blakol-cfw-settings-page__hint">
					{__(
						'The heading, column count, label position, and price options apply to the inline layout. Switch to “Inline, expands in place” above to set them.',
						'blakol-configurator'
					)}
				</p>
			)}
		</>
	);
}

function PricingTab({ valueOf, update }: TabProps): JSX.Element {
	// On by default. The custom format rows show only when it is turned off.
	const useWc = valueOf('price_format_use_wc') !== false;
	return (
		<>
			<ToggleControl
				label={__(
					'Use WooCommerce currency format',
					'blakol-configurator'
				)}
				help={__(
					'When on (default), configurator prices — on the product page and in the cart breakdown — match your WooCommerce currency settings (symbol position, decimals, and separators). Turn off to set your own below.',
					'blakol-configurator'
				)}
				checked={useWc}
				onChange={(v) => update('price_format_use_wc', v)}
				__nextHasNoMarginBottom
			/>
			{useWc ? (
				<p className="blakol-cfw-settings-page__hint">
					{__(
						'Prices follow WooCommerce → Settings → General → Currency options. The currency symbol always comes from WooCommerce.',
						'blakol-configurator'
					)}
				</p>
			) : (
				<>
					<SelectControl
						label={__(
							'Currency symbol position',
							'blakol-configurator'
						)}
						help={__(
							'The symbol itself always comes from WooCommerce; this only changes where it sits.',
							'blakol-configurator'
						)}
						value={
							String(
								valueOf('price_currency_pos') ?? 'left'
							) as CurrencyPosValue
						}
						options={[
							{
								label: __(
									'Left — $99.00',
									'blakol-configurator'
								),
								value: 'left',
							},
							{
								label: __(
									'Right — 99.00$',
									'blakol-configurator'
								),
								value: 'right',
							},
							{
								label: __(
									'Left with space — $ 99.00',
									'blakol-configurator'
								),
								value: 'left_space',
							},
							{
								label: __(
									'Right with space — 99.00 $',
									'blakol-configurator'
								),
								value: 'right_space',
							},
						]}
						onChange={(v: CurrencyPosValue) =>
							update('price_currency_pos', v)
						}
						__next40pxDefaultSize
						__nextHasNoMarginBottom
					/>
					<RangeControl
						label={__('Number of decimals', 'blakol-configurator')}
						help={__(
							'How many decimal places configurator prices show. Set 0 for whole units only.',
							'blakol-configurator'
						)}
						min={0}
						max={6}
						step={1}
						value={Number(valueOf('price_decimals') ?? 2)}
						onChange={(v?: number) =>
							update(
								'price_decimals',
								typeof v === 'number' && Number.isFinite(v)
									? v
									: 2
							)
						}
						__next40pxDefaultSize
						__nextHasNoMarginBottom
					/>
					<TextControl
						label={__('Decimal separator', 'blakol-configurator')}
						help={__(
							'The character between whole units and decimals — a dot in 12.50, a comma in 12,50.',
							'blakol-configurator'
						)}
						value={String(valueOf('price_decimal_sep') ?? '.')}
						onChange={(v) => update('price_decimal_sep', v)}
						__next40pxDefaultSize
						__nextHasNoMarginBottom
					/>
					<TextControl
						label={__('Thousands separator', 'blakol-configurator')}
						help={__(
							'Leave blank for no grouping. A space is allowed.',
							'blakol-configurator'
						)}
						value={String(valueOf('price_thousand_sep') ?? ',')}
						onChange={(v) => update('price_thousand_sep', v)}
						__next40pxDefaultSize
						__nextHasNoMarginBottom
					/>
				</>
			)}
		</>
	);
}

function AdvancedTab({ valueOf, update }: TabProps): JSX.Element {
	return (
		<>
			<ToggleControl
				label={__(
					'Remove all plugin data on uninstall',
					'blakol-configurator'
				)}
				help={__(
					'When ON, uninstalling the plugin drops its database tables and deletes its options. Default OFF (data is preserved across uninstall/reinstall cycles).',
					'blakol-configurator'
				)}
				checked={valueOf('remove_data_on_uninstall') === true}
				onChange={(v) => update('remove_data_on_uninstall', v)}
				__nextHasNoMarginBottom
			/>
			{/* Data retention cleanup (GDPR). 0, the default, turns it off. */}
			<TextControl
				label={__(
					'Auto-delete unordered configurations older than (days)',
					'blakol-configurator'
				)}
				help={__(
					'Daily background job. Configurations linked to a placed order are always preserved; only draft, in-cart, and abandoned configurations are eligible. Set to 0 to disable (default).',
					'blakol-configurator'
				)}
				type="number"
				value={String(valueOf('data_retention_days') ?? 0)}
				onChange={(v) => {
					const n = Math.max(
						0,
						Math.min(3650, Math.round(Number(v) || 0))
					);
					update('data_retention_days', n);
				}}
				__next40pxDefaultSize
				__nextHasNoMarginBottom
			/>
			{/* The "Powered by Blakol" credit, off unless the shop owner
			    turns it on. */}
			<ToggleControl
				label={__('Show “Powered by Blakol”', 'blakol-configurator')}
				help={__(
					'Adds a small “Powered by Blakol” link under the FORM on product pages. Off by default.',
					'blakol-configurator'
				)}
				checked={valueOf('show_credit') === true}
				onChange={(v) => update('show_credit', v)}
				__nextHasNoMarginBottom
			/>
		</>
	);
}

export function SettingsPage(): JSX.Element {
	const boot = window.blakolCfwSettings;

	const [values, setValues] = useState<Record<string, unknown>>(boot.values);
	const [dirty, setDirty] = useState<Record<string, unknown>>({});
	const [saving, setSaving] = useState(false);
	const [notice, setNotice] = useState<{
		status: 'success' | 'error';
		message: string;
	} | null>(null);

	function valueOf(id: string): unknown {
		if (id in dirty) {
			return dirty[id];
		}
		const meta = boot.keys[id];
		if (!meta) {
			return undefined;
		}
		return readPath(values, meta.path);
	}

	function update(id: string, next: unknown): void {
		setDirty((prev) => ({ ...prev, [id]: next }));
	}

	async function save(): Promise<void> {
		if (Object.keys(dirty).length === 0 || saving) {
			return;
		}
		setSaving(true);
		setNotice(null);
		try {
			const res = (await apiFetch({
				path: '/blakol-cfw/v1/settings',
				method: 'POST',
				data: { values: dirty },
			})) as {
				ok: boolean;
				values: Record<string, unknown>;
				rejected: string[];
			};
			setValues(res.values);
			setDirty({});
			setNotice({
				status: 'success',
				message:
					res.rejected && res.rejected.length > 0
						? sprintf(
								/* translators: %s: comma-separated key list. */
								__(
									'Saved — but these were rejected: %s',
									'blakol-configurator'
								),
								res.rejected.join(', ')
							)
						: __('Settings saved.', 'blakol-configurator'),
			});
		} catch (err) {
			setNotice({
				status: 'error',
				message: __(
					'Could not save settings. Please try again.',
					'blakol-configurator'
				),
			});
		} finally {
			setSaving(false);
		}
	}

	const tabs = placeTabs(
		[
			{ name: 'display', title: __('Display', 'blakol-configurator') },
			{
				name: 'multistep',
				title: __('Multistep', 'blakol-configurator'),
			},
			{
				name: 'cart',
				title: __('Cart & Checkout', 'blakol-configurator'),
			},
			{ name: 'pricing', title: __('Pricing', 'blakol-configurator') },
			{
				name: 'advanced',
				title: __('Advanced', 'blakol-configurator'),
			},
		],
		boot
	);

	// Rebuilt each render, which is fine; only the tab components' identity
	// must stay stable (see TabProps).
	const tabProps: TabProps = { boot, valueOf, update };

	const dirtyCount = Object.keys(dirty).length;

	return (
		<div className="blakol-cfw-settings-page">
			<h1>{__('Configurator Settings', 'blakol-configurator')}</h1>
			<p>
				{__(
					'Site-wide credentials, data lifecycle, and default values inherited by new FORMs. Per-FORM Settings still win for any FORM that overrides a default.',
					'blakol-configurator'
				)}
			</p>
			{notice && (
				<Notice
					status={notice.status}
					isDismissible
					onRemove={() => setNotice(null)}
				>
					{notice.message}
				</Notice>
			)}
			<TabPanel
				className="blakol-cfw-settings-page__tabs"
				tabs={tabs}
				// TabPanel reads this on mount only, so re-renders do not
				// switch tabs.
				initialTabName={requestedTabName(tabs.map((t) => t.name))}
			>
				{(tab) => {
					const Added = tabs.find(
						(t) => t.name === tab.name
					)?.component;
					return (
						<div className="blakol-cfw-settings-page__tab-body">
							<Sections tab={tab.name} at="start" {...tabProps} />
							{tab.name === 'display' && (
								<DisplayTab {...tabProps} />
							)}
							{tab.name === 'multistep' && (
								<MultistepTab {...tabProps} />
							)}
							{tab.name === 'cart' && <CartTab {...tabProps} />}
							{tab.name === 'pricing' && (
								<PricingTab {...tabProps} />
							)}
							{tab.name === 'advanced' && (
								<AdvancedTab {...tabProps} />
							)}
							{Added && <Added {...tabProps} />}
							<Sections tab={tab.name} at="end" {...tabProps} />
						</div>
					);
				}}
			</TabPanel>
			<div className="blakol-cfw-settings-page__footer">
				<Button
					variant="primary"
					onClick={save}
					disabled={dirtyCount === 0 || saving}
				>
					{saving && <Spinner />}
					{dirtyCount === 0
						? __('No changes', 'blakol-configurator')
						: sprintf(
								/* translators: %d: number of changed settings. */
								__('Save changes (%d)', 'blakol-configurator'),
								dirtyCount
							)}
				</Button>
			</div>
		</div>
	);
}

export default SettingsPage;
