/**
 * What another bundle can add to the Settings page before it mounts:
 * whole tabs, sections at the start or end of a tab, and choices in a
 * setting's select. The page itself knows none of them.
 *
 * Every component must be declared at module scope: a component created on
 * each render is a new type, and each keystroke would remount it and lose
 * the focused input.
 */

/** Per-setting metadata needed to render a row. */
export interface KeyMeta {
	type: 'bool' | 'string' | 'int' | 'enum';
	scope: 'global' | 'form_default';
	enum: string[] | null;
	path: string;
}

/** The boot data `Admin\SettingsPage` prints on `window.blakolCfwSettings`. */
export interface SettingsBoot {
	restUrl: string;
	restNonce: string;
	values: Record<string, unknown>;
	keys: Record<string, KeyMeta>;
	pluginVersion: string;
}

/** What every tab and section gets from the page. */
export interface SettingsTabProps {
	boot: SettingsBoot;
	valueOf: (id: string) => unknown;
	update: (id: string, next: unknown) => void;
}

/** A tab or section component. */
export type SettingsComponent = (props: SettingsTabProps) => JSX.Element;

/** One choice in a setting's select. */
export interface SettingOption {
	label: string;
	value: string;
	disabled?: boolean;
	/** Listed only while it is the stored value, so saving never rewrites it. */
	onlyWhenStored?: boolean;
}

interface ExtraTab {
	name: string;
	/** The tab's title, or `(boot) => title`. */
	title: string | ((boot: SettingsBoot) => string);
	component: SettingsComponent;
	/** The tab to place it before; at the end when absent or unknown. */
	before?: string;
}

const tabs: ExtraTab[] = [];
const sections: Record<
	string,
	{ component: SettingsComponent; at: 'start' | 'end' }[]
> = {};
const options: Record<string, ((boot: SettingsBoot) => SettingOption[])[]> = {};

/**
 * Add a whole tab.
 *
 * @param tab The tab.
 */
export function addSettingsTab(tab: ExtraTab): void {
	tabs.push(tab);
}

/**
 * Add a section to a tab, before or after the tab's own rows.
 *
 * @param tabName   The tab's name.
 * @param component The section.
 * @param at        `start` or `end` (default).
 */
export function addSettingsSection(
	tabName: string,
	component: SettingsComponent,
	at: 'start' | 'end' = 'end'
): void {
	(sections[tabName] = sections[tabName] || []).push({ component, at });
}

/**
 * Add choices to a setting's select, after the page's own.
 *
 * @param settingId The setting id.
 * @param provide   `(boot) => choices`.
 */
export function addSettingOptions(
	settingId: string,
	provide: (boot: SettingsBoot) => SettingOption[]
): void {
	(options[settingId] = options[settingId] || []).push(provide);
}

/**
 * The page's tabs with the added ones placed.
 *
 * @param own  The page's own tabs, in order.
 * @param boot The boot data, for a title that depends on it.
 * @return Every tab, in order, with each added tab's component (null for the
 *         page's own).
 */
export function placeTabs(
	own: { name: string; title: string }[],
	boot: SettingsBoot
): { name: string; title: string; component: SettingsComponent | null }[] {
	const out: {
		name: string;
		title: string;
		component: SettingsComponent | null;
	}[] = own.map((t) => ({
		...t,
		component: null as SettingsComponent | null,
	}));
	tabs.forEach((tab) => {
		const at = tab.before
			? out.findIndex((t) => t.name === tab.before)
			: -1;
		const entry = {
			name: tab.name,
			title:
				typeof tab.title === 'function' ? tab.title(boot) : tab.title,
			component: tab.component,
		};
		if (at === -1) {
			out.push(entry);
		} else {
			out.splice(at, 0, entry);
		}
	});
	return out;
}

/**
 * The sections added to a tab at one position.
 *
 * @param tabName The tab's name.
 * @param at      `start` or `end`.
 * @return The section components, in the order they were added.
 */
export function sectionsFor(
	tabName: string,
	at: 'start' | 'end'
): SettingsComponent[] {
	return (sections[tabName] || [])
		.filter((s) => s.at === at)
		.map((s) => s.component);
}

/**
 * The choices added to a setting's select.
 *
 * @param settingId The setting id.
 * @param boot      The boot data.
 * @return The added choices.
 */
export function optionsFor(
	settingId: string,
	boot: SettingsBoot
): SettingOption[] {
	return (options[settingId] || []).flatMap((provide) => provide(boot));
}
