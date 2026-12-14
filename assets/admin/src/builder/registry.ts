/**
 * What another bundle can add to the builder before it mounts. The builder
 * itself knows none of it.
 *
 * Every component must be declared at module scope: a component created on
 * each render is a new type, and each keystroke would remount it and lose
 * the focused input.
 */

import type { Action } from '@wordpress/dataviews';

import type { FieldReferences } from './conditionRefs';
import type { OptionRow } from './views/fields/OptionsEditor';
import type {
	FieldDraft,
	FieldPricing,
	FormDisplayMode,
	FormSummary,
	StepDraft,
} from './types';

/** What a FORM editor tab gets from the page. */
export interface FormTabProps {
	formId: number;
}

/** A FORM editor tab component. */
export type FormTabComponent = (props: FormTabProps) => JSX.Element;

interface ExtraFormTab {
	name: string;
	/** The tab's title, or a function returning it (read at render). */
	title: string | (() => string);
	component: FormTabComponent;
	/** The tab to place it before; at the end when absent or unknown. */
	before?: string;
}

const formTabs: ExtraFormTab[] = [];

/**
 * Add a tab to the FORM editor.
 *
 * @param tab The tab.
 */
export function addFormTab(tab: ExtraFormTab): void {
	formTabs.push(tab);
}

/**
 * The FORM editor's tabs with the added ones placed.
 *
 * @param own The editor's own tabs, in order.
 * @return Every tab, in order, with each added tab's component (null for the
 *         editor's own).
 */
export function placeFormTabs(
	own: { name: string; title: string }[]
): { name: string; title: string; component: FormTabComponent | null }[] {
	const out = own.map((t) => ({
		...t,
		component: null as FormTabComponent | null,
	}));
	formTabs.forEach((tab) => {
		const at = tab.before
			? out.findIndex((t) => t.name === tab.before)
			: -1;
		const entry = {
			name: tab.name,
			title: typeof tab.title === 'function' ? tab.title() : tab.title,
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

/** What the FORM list lends an added button or row action. */
export interface FormListHost {
	/** Open a FORM in the builder. */
	openForm: (formId: number) => void;
	/** Fetch the list again. */
	refresh: () => void;
	/** Show a dialog; `render` gets the function that closes it. */
	showModal: (render: (close: () => void) => JSX.Element) => void;
}

interface FormListButton {
	/** The label, or a function returning it (read at render). */
	label: string | (() => string);
	onClick: (host: FormListHost) => void;
}

interface FormListAction {
	/** The row action, or null to add none. */
	provide: (host: FormListHost) => Action<FormSummary> | null;
	/** The action to place it before; at the end when absent or unknown. */
	before?: string;
}

const formListButtons: FormListButton[] = [];
const formListActions: FormListAction[] = [];

/**
 * Add a button to the FORM list, after "Create new FORM".
 *
 * @param button The button.
 */
export function addFormListButton(button: FormListButton): void {
	formListButtons.push(button);
}

/**
 * The added FORM list buttons, with their labels read.
 *
 * @return Each button's label and click handler.
 */
export function listButtons(): {
	label: string;
	onClick: (host: FormListHost) => void;
}[] {
	return formListButtons.map((b) => ({
		label: typeof b.label === 'function' ? b.label() : b.label,
		onClick: b.onClick,
	}));
}

/**
 * Add a row action to the FORM list.
 *
 * @param action The action.
 */
export function addFormListAction(action: FormListAction): void {
	formListActions.push(action);
}

/**
 * The FORM list's row actions with the added ones placed.
 *
 * @param own  The list's own actions, in order.
 * @param host What the actions may call.
 * @return Every action, in order.
 */
export function placeListActions(
	own: Action<FormSummary>[],
	host: FormListHost
): Action<FormSummary>[] {
	const out = [...own];
	formListActions.forEach(({ provide, before }) => {
		const action = provide(host);
		if (!action) {
			return;
		}
		const at = before ? out.findIndex((a) => a.id === before) : -1;
		if (at === -1) {
			out.push(action);
		} else {
			out.splice(at, 0, action);
		}
	});
	return out;
}

/** What an item in the FORM editor's top bar gets. */
export interface FormToolbarProps {
	/** The FORM being edited (null while it loads). */
	form: { id: number; slug: string } | null;
	/** Whether the editor has unsaved changes. */
	dirty: boolean;
}

/** An item in the FORM editor's top bar. */
export type FormToolbarComponent = (
	props: FormToolbarProps
) => JSX.Element | null;

const toolbarItems: FormToolbarComponent[] = [];

/**
 * Add an item to the FORM editor's top bar, before Save.
 *
 * @param component The item.
 */
export function addFormToolbarItem(component: FormToolbarComponent): void {
	toolbarItems.push(component);
}

/**
 * The added top bar items.
 *
 * @return The item components, in the order they were added.
 */
export function formToolbarItems(): FormToolbarComponent[] {
	return toolbarItems;
}

/** One choice in a display mode picker. */
export interface DisplayModeChoice {
	value: FormDisplayMode;
	label: string;
	disabled?: boolean;
}

const displayModeProviders: ((
	current: FormDisplayMode | null
) => DisplayModeChoice[])[] = [];

/**
 * Add choices to the display mode pickers, after Embedded. The create
 * dialog leaves out disabled ones.
 *
 * @param provide `(current) => choices`; `current` is the FORM's stored mode
 *                on the edit page, null in the create dialog.
 */
export function addDisplayModes(
	provide: (current: FormDisplayMode | null) => DisplayModeChoice[]
): void {
	displayModeProviders.push(provide);
}

/**
 * The added display mode choices.
 *
 * @param current The FORM's stored mode, or null.
 * @return The choices, in the order they were added.
 */
export function addedDisplayModes(
	current: FormDisplayMode | null
): DisplayModeChoice[] {
	return displayModeProviders.flatMap((provide) => provide(current));
}

/** What the FORM Settings tab and each of its sections get. */
export interface FormSettingsSectionProps {
	/** The FORM settings blob being edited. */
	settings: Record<string, unknown>;
	/** Writer called with the full next settings object on any change. */
	onChangeSettings: (next: Record<string, unknown>) => void;
	/** The FORM's display mode. */
	displayMode: FormDisplayMode;
	/** Whether the FORM is a multi-step wizard. */
	isMultistep: boolean;
	/** Options Panel defaults for FORM settings, from the boot payload. */
	settingsDefaults: Record<string, unknown>;
}

/** A section of the FORM Settings tab. */
export type FormSettingsSection = (
	props: FormSettingsSectionProps
) => JSX.Element | null;

/**
 * Where a section goes in the FORM Settings tab:
 *
 *   - `start`: at the top;
 *   - `labels`: in the button-label block, after "Add to cart button label";
 *   - `features`: after the cart badge;
 *   - `multistep`: in the multi-step block, after the step layout (shown
 *     only for a multi-step FORM);
 *   - `end`: at the bottom.
 */
export type FormSettingsSlot =
	| 'start'
	| 'labels'
	| 'features'
	| 'multistep'
	| 'end';

const settingsSections: Record<string, FormSettingsSection[]> = {};

/**
 * Add a section to the FORM Settings tab.
 *
 * @param slot      Where it goes.
 * @param component The section.
 */
export function addFormSettingsSection(
	slot: FormSettingsSlot,
	component: FormSettingsSection
): void {
	(settingsSections[slot] = settingsSections[slot] || []).push(component);
}

/**
 * The sections added at one place.
 *
 * @param slot The place.
 * @return The section components, in the order they were added.
 */
export function formSettingsSections(
	slot: FormSettingsSlot
): FormSettingsSection[] {
	return settingsSections[slot] || [];
}

/** A multi-step layout another bundle knows. */
export interface StepLayoutChoice {
	value: string;
	label: string;
}

const stepLayouts: StepLayoutChoice[] = [];

/**
 * Add a step layout the FORM may be stored on. The picker shows it, disabled,
 * on a FORM that uses it.
 *
 * @param layout The layout.
 */
export function addStepLayout(layout: StepLayoutChoice): void {
	stepLayouts.push(layout);
}

/**
 * The added step layouts.
 *
 * @return The layouts, in the order they were added.
 */
export function addedStepLayouts(): StepLayoutChoice[] {
	return stepLayouts;
}

interface StepAction {
	/** The button's label, or a function returning it (read at render). */
	label: string | (() => string);
	/** The dialog the button opens for a step; `close` closes it. */
	dialog: (stepLocalId: string, close: () => void) => JSX.Element;
}

const stepActions: StepAction[] = [];

/**
 * Add a button to the Panel view's step dialog. Clicking it closes the step
 * dialog and opens the action's own.
 *
 * @param action The button.
 */
export function addStepAction(action: StepAction): void {
	stepActions.push(action);
}

/**
 * The added step dialog buttons, with their labels read.
 *
 * @return Each button's label and dialog.
 */
export function addedStepActions(): {
	label: string;
	dialog: StepAction['dialog'];
}[] {
	return stepActions.map((a) => ({
		label: typeof a.label === 'function' ? a.label() : a.label,
		dialog: a.dialog,
	}));
}

/** What a header above the Fields & Steps sections gets. */
export interface StepsHeaderProps {
	/** The FORM's steps, in order. */
	steps: StepDraft[];
}

/** A header above the Fields & Steps sections of a multi-step FORM. */
export type StepsHeaderComponent = (
	props: StepsHeaderProps
) => JSX.Element | null;

const stepsHeaders: StepsHeaderComponent[] = [];

/**
 * Add a header above the Fields & Steps sections, shown for a multi-step
 * FORM with at least one step.
 *
 * @param component The header.
 */
export function addStepsHeader(component: StepsHeaderComponent): void {
	stepsHeaders.push(component);
}

/**
 * The added headers.
 *
 * @return The header components, in the order they were added.
 */
export function addedStepsHeaders(): StepsHeaderComponent[] {
	return stepsHeaders;
}

/** What a section of the field editor gets. */
export interface FieldSectionProps {
	field: FieldDraft;
	onPatch: (patch: Partial<FieldDraft>) => void;
}

/** A section of the field editor. */
export type FieldSection = (props: FieldSectionProps) => JSX.Element | null;

/**
 * Where a section goes in the field editor:
 *
 *   - `layout`: after the visibility switches, before the type's settings;
 *   - `choices`: at the top of a choice field's options block;
 *   - `type`: with the type-specific settings (a field shows only its own
 *     type's, so their order does not matter).
 */
export type FieldSectionSlot = 'layout' | 'choices' | 'type';

const fieldSections: Record<string, FieldSection[]> = {};

/**
 * Add a section to the field editor.
 *
 * @param slot      Where it goes.
 * @param component The section.
 */
export function addFieldSection(
	slot: FieldSectionSlot,
	component: FieldSection
): void {
	(fieldSections[slot] = fieldSections[slot] || []).push(component);
}

/**
 * The sections added at one place.
 *
 * @param slot The place.
 * @return The section components, in the order they were added.
 */
export function addedFieldSections(slot: FieldSectionSlot): FieldSection[] {
	return fieldSections[slot] || [];
}

/** How the field editor treats a field type another bundle adds. */
export interface FieldTypeTraits {
	/** Collects no value: no placeholder, help, required, order row or price. */
	valueless?: boolean;
	/** Has a value the shopper never sees: no help text, required or label. */
	hidden?: boolean;
	/** Edited with the shared options editor, for one value or several. */
	choice?: 'single' | 'multiple';
}

const typeTraits: Record<string, FieldTypeTraits> = {};

/**
 * Say how the field editor treats a field type.
 *
 * @param type   The field type.
 * @param traits Its traits.
 */
export function addFieldTypeTraits(
	type: string,
	traits: FieldTypeTraits
): void {
	typeTraits[type] = { ...typeTraits[type], ...traits };
}

/**
 * A field type's added traits.
 *
 * @param type The field type.
 * @return Its traits (none when nothing was added).
 */
export function fieldTypeTraits(type: string): FieldTypeTraits {
	return typeTraits[type] || {};
}

const optionRouters: {
	test: (field: FieldDraft) => boolean;
	notice: () => string;
}[] = [];

/**
 * Mark choice fields whose options each open a branch of the flow: their
 * options editor shows `notice` and no default marker.
 *
 * @param test   `(field) => whether it routes`.
 * @param notice `() => the note` the options editor shows.
 */
export function addOptionRouter(
	test: (field: FieldDraft) => boolean,
	notice: () => string
): void {
	optionRouters.push({ test, notice });
}

/**
 * The note for a choice field whose options route the flow.
 *
 * @param field The field.
 * @return The note, or null when the field does not route.
 */
export function optionRouterNotice(field: FieldDraft): string | null {
	const router = optionRouters.find((r) => r.test(field));
	return router ? router.notice() : null;
}

let fileUploadNote: (() => string) | null = null;

/**
 * Word the note under the image upload field's settings.
 *
 * @param text `() => the note`.
 */
export function setFileUploadNotice(text: () => string): void {
	fileUploadNote = text;
}

/**
 * The note under the image upload field's settings, or null for the
 * editor's own.
 *
 * @return The added note, or null.
 */
export function fileUploadNotice(): string | null {
	return fileUploadNote ? fileUploadNote() : null;
}

/** What a section in one option's box of the options editor gets. */
export interface OptionBoxProps {
	option: OptionRow;
	/** Whether the field's options are real elements (not `<option>`s). */
	extras: boolean;
	/** The field's pricing, or null. */
	pricing: FieldPricing | null;
	/** Writes a change to this option. */
	onPatch: (part: Partial<OptionRow>) => void;
	/** Writes the field's next `pricing.options`. */
	onPricingChange: (next: FieldPricing['options']) => void;
}

/** A section in one option's box. */
export type OptionBoxSection = (props: OptionBoxProps) => JSX.Element | null;

const optionBoxSections: OptionBoxSection[] = [];

/**
 * Add a section to each option's box, after its title and value.
 *
 * @param component The section.
 */
export function addOptionBoxSection(component: OptionBoxSection): void {
	optionBoxSections.push(component);
}

/**
 * The added option box sections.
 *
 * @return The section components, in the order they were added.
 */
export function addedOptionBoxSections(): OptionBoxSection[] {
	return optionBoxSections;
}

let pricingSection: FieldSection | null = null;

/**
 * Replace the field editor's Pricing block.
 *
 * @param component The block.
 */
export function setPricingSection(component: FieldSection): void {
	pricingSection = component;
}

/**
 * The block replacing the field editor's Pricing block.
 *
 * @return The block, or null for the editor's own.
 */
export function replacedPricingSection(): FieldSection | null {
	return pricingSection;
}

const pricingBadges: Record<string, () => string> = {};

/**
 * Name a pricing mode for the field badges and price chips.
 *
 * @param mode  The mode.
 * @param badge `() => its short name`.
 */
export function addPricingBadge(mode: string, badge: () => string): void {
	pricingBadges[mode] = badge;
}

/**
 * An added pricing mode's short name.
 *
 * @param mode The mode.
 * @return The name, or null when none was added.
 */
export function addedPricingBadge(mode: string): string | null {
	return pricingBadges[mode] ? pricingBadges[mode]() : null;
}

let conditionsSection: FieldSection | null = null;

/**
 * Replace the field editor's Conditional logic block.
 *
 * @param component The block.
 */
export function setConditionsSection(component: FieldSection): void {
	conditionsSection = component;
}

/**
 * The block replacing the field editor's Conditional logic block.
 *
 * @return The block, or null for the editor's own.
 */
export function replacedConditionsSection(): FieldSection | null {
	return conditionsSection;
}

/** What a pane docked beside the FORM editor's tabs gets. */
export interface EditorSidePaneProps {
	/** The FORM settings being edited, unsaved changes included. */
	settings: Record<string, unknown>;
	/** The display mode being edited. */
	displayMode: string;
	/** Closes the pane. */
	onClose: () => void;
}

interface EditorSidePane {
	/** The top bar button's label while the pane is closed. */
	showLabel: () => string;
	/** The same button's label while the pane is open. */
	hideLabel: () => string;
	component: (props: EditorSidePaneProps) => JSX.Element;
}

let sidePane: EditorSidePane | null = null;

/**
 * Give the FORM editor a pane it can dock beside its tabs, opened from a
 * button in its top bar.
 *
 * @param pane The pane.
 */
export function setEditorSidePane(pane: EditorSidePane): void {
	sidePane = pane;
}

/**
 * The FORM editor's side pane.
 *
 * @return The pane, or null for none.
 */
export function editorSidePane(): EditorSidePane | null {
	return sidePane;
}

/** Another UI for the builder page, which a page load switches to. */
export interface OtherBuilderView {
	/** Whether it takes this page load; the builder then renders nothing. */
	mountsHere: () => boolean;
	/** A screen to show in place of the builder on this load, or null. */
	strandedScreen: () => JSX.Element | null;
	/** Whether opening a FORM from the list must load the page for it. */
	opensForms: () => boolean;
	/** The FORM editor's switch button label, or null for no button. */
	switchLabel: () => string | null;
	/** Why it cannot open now, or null when it can. */
	blockedMessage: () => string | null;
	/** Why this load shows the FORM editor instead of it, or null. */
	shownInsteadMessage: () => string | null;
	/** The question asked before leaving unsaved changes for it. */
	leaveQuestion: () => string;
	/** Make it the author's choice; the editor then reloads the page. */
	choose: () => void;
}

let otherView: OtherBuilderView | null = null;

/**
 * Give the builder page another UI to switch to.
 *
 * @param view The other view.
 */
export function setOtherBuilderView(view: OtherBuilderView): void {
	otherView = view;
}

/**
 * The builder page's other UI.
 *
 * @return It, or null for none.
 */
export function otherBuilderView(): OtherBuilderView | null {
	return otherView;
}

let listFooter: (() => JSX.Element | null) | null | undefined;

/**
 * Replace what shows under the FORM list (the static list of what Pro adds),
 * or pass null for nothing.
 *
 * @param component The footer, or null.
 */
export function setFormListFooter(
	component: (() => JSX.Element | null) | null
): void {
	listFooter = component;
}

/**
 * The footer replacing the FORM list's own.
 *
 * @return It, null for none, or undefined for the list's own.
 */
export function replacedFormListFooter():
	| (() => JSX.Element | null)
	| null
	| undefined {
	return listFooter;
}

const fieldReferenceLines: ((refs: FieldReferences) => string[])[] = [];

/**
 * Add lines to a field's delete prompt, one per kind of rule that reads the
 * field and goes with it.
 *
 * @param lines `(refs) => readable lines`, none when there is nothing to say.
 */
export function addFieldReferenceLines(
	lines: (refs: FieldReferences) => string[]
): void {
	fieldReferenceLines.push(lines);
}

/**
 * The added lines for one field's references.
 *
 * @param refs Where the field's key is used.
 * @return Readable lines.
 */
export function addedFieldReferenceLines(refs: FieldReferences): string[] {
	return fieldReferenceLines.flatMap((lines) => lines(refs));
}

/** What an added price label gets: the amount and the two ways to print it. */
export interface PriceLabelParts {
	amount: number;
	/** The amount as money with its sign ("+5,00 zł", "−5,00 zł"). */
	signed: () => string;
	/** The amount as money without a sign ("5,00 zł"). */
	plain: () => string;
}

const priceLabels: Record<string, (parts: PriceLabelParts) => string | null> =
	{};

/**
 * Label a pricing mode that charges one number, for the field's price pill.
 * A mode without one shows its short name ({@see addPricingBadge}).
 *
 * @param mode  The mode.
 * @param label `(parts) => the label`, or null for no label.
 */
export function addPriceLabel(
	mode: string,
	label: (parts: PriceLabelParts) => string | null
): void {
	priceLabels[mode] = label;
}

/**
 * An added mode's price label.
 *
 * @param mode  The mode.
 * @param parts The amount and its printers.
 * @return The label, null for no label, or undefined when none was added.
 */
export function addedPriceLabel(
	mode: string,
	parts: PriceLabelParts
): string | null | undefined {
	return priceLabels[mode] ? priceLabels[mode](parts) : undefined;
}
