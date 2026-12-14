/**
 * The Panel view FORM editor: header (name, slug, status, display mode),
 * Save, the unsaved-changes guard and the editor tabs.
 *
 * It keeps a local working copy of the FORM's own data and compares it with
 * the store's last server state to tell whether there are unsaved changes.
 * After a save the server's copy (the slug may get a suffix) replaces it.
 */

import apiFetch from '@wordpress/api-fetch';
import {
	Button,
	Notice,
	SelectControl,
	Spinner,
	TabPanel,
	TextControl,
	ToggleControl,
} from '@wordpress/components';
import { select as readStore, useDispatch, useSelect } from '@wordpress/data';
import { useEffect, useMemo, useRef, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';

import { editDisplayModes } from '../displayModes';
import { asSettingsObject } from '../settingsBlob';
import {
	STORE_NAME,
	type SaveGraphResult,
	type UpdateFormPayload,
} from '../store';
import { FormLockDialog } from '../components/FormLockDialog';
import { useFormLock } from '../formLock';
import type {
	BlakolCfwAdminBoot,
	FormConflictReport,
	FormDetail,
	FormDisplayMode,
	FormStatus,
} from '../types';
import {
	editorSidePane,
	formToolbarItems,
	otherBuilderView,
	placeFormTabs,
} from '../registry';
import { FieldsStepsPanel } from './FieldsStepsPanel';
import { FormAssignmentsTab } from './FormAssignmentsTab';
import { FormSettingsTab } from './FormSettingsTab';

interface EditFormPageProps {
	formId: number;
}

/** The editable subset the shell tracks as a local working copy. */
interface DraftState {
	name: string;
	slug: string;
	status: FormStatus;
	displayMode: FormDisplayMode;
	/** The FORM's settings object. */
	settings: Record<string, unknown>;
}

/**
 * Display label for a status value (same as FormsList's `statusLabel`).
 *
 * @param status Raw status string.
 */
function statusLabel(status: FormStatus): string {
	switch (status) {
		case 'active':
			return __('Active', 'blakol-configurator');
		case 'archived':
			return __('Archived', 'blakol-configurator');
		case 'draft':
		default:
			return __('Draft', 'blakol-configurator');
	}
}

/**
 * Navigate back to the FORM list. The App's `useRoute` re-reads the URL on
 * `popstate`.
 */
function navigateToList(): void {
	const url = new URL(window.location.href);
	url.searchParams.delete('view');
	url.searchParams.delete('form_id');
	window.history.pushState({}, '', url.toString());
	window.dispatchEvent(new PopStateEvent('popstate'));
}

/**
 * Translate the deprecated `displayMode: 'multistep'` into
 * `displayMode: 'embedded'` plus `settings.is_multistep: true`.
 *
 * A FORM already in the new shape is returned unchanged. Applied to both the
 * draft and the unsaved-changes baseline, so opening an old FORM does not
 * count as a change.
 *
 * @param displayMode Raw displayMode from the server.
 * @param settings    Raw settings JSON from the server.
 * @return Normalized displayMode + settings.
 */
function normalizeLegacyMultistep(
	displayMode: FormDisplayMode,
	settings: Record<string, unknown>
): { displayMode: FormDisplayMode; settings: Record<string, unknown> } {
	if (displayMode === 'multistep') {
		return {
			displayMode: 'embedded',
			settings: { ...settings, is_multistep: true },
		};
	}
	return { displayMode, settings };
}

/**
 * Build a DraftState from a server FormDetail.
 *
 * @param form Server's last-known FORM detail.
 */
function draftFrom(form: FormDetail): DraftState {
	const normalized = normalizeLegacyMultistep(
		form.displayMode,
		asSettingsObject(form.settings)
	);
	return {
		name: form.name,
		slug: form.slug,
		status: form.status,
		displayMode: normalized.displayMode,
		settings: normalized.settings,
	};
}

export function EditFormPage({ formId }: EditFormPageProps): JSX.Element {
	type EditSelectors = {
		getEditingForm: () => FormDetail | null;
		isEditingFormLoading: () => boolean;
		isEditingFormSaving: () => boolean;
		getEditingFormError: () => string | null;
		areFieldsDirty: () => boolean;
		areStepsDirty: () => boolean;
		getBoot: () => BlakolCfwAdminBoot;
	};

	const {
		form,
		loading,
		saving,
		error,
		fieldsDirty,
		stepsDirty,
		settingsDefaults,
	} = useSelect((select) => {
		const store = select(STORE_NAME) as unknown as EditSelectors;
		return {
			form: store.getEditingForm(),
			loading: store.isEditingFormLoading(),
			saving: store.isEditingFormSaving(),
			error: store.getEditingFormError(),
			fieldsDirty: store.areFieldsDirty(),
			stepsDirty: store.areStepsDirty(),
			settingsDefaults: store.getBoot().settingsDefaults,
		};
	}, []);

	const { fetchGraph, saveGraph, clearEditing, clearFields, clearSteps } =
		useDispatch(STORE_NAME) as {
			fetchGraph: (id: number) => void;
			saveGraph: (
				id: number,
				form: UpdateFormPayload,
				window: string
			) => Promise<SaveGraphResult>;
			clearEditing: () => void;
			clearFields: () => void;
			clearSteps: () => void;
		};

	const [draft, setDraft] = useState<DraftState | null>(null);
	const [saveError, setSaveError] = useState<string | null>(null);
	// Another builder view (`setOtherBuilderView()`): why it is not shown,
	// set on open and by its switch button.
	const otherView = otherBuilderView();
	const [otherBlocked, setOtherBlocked] = useState<string | null>(() =>
		otherView ? otherView.shownInsteadMessage() : null
	);
	// Covers the whole Save click, so a second click cannot send the same new
	// steps and fields twice.
	const [saveInFlight, setSaveInFlight] = useState(false);
	const [showSidePane, setShowSidePane] = useState(false);
	const sidePane = editorSidePane();
	const [conflictReport, setConflictReport] =
		useState<FormConflictReport | null>(null);

	// Load the whole FORM when the form id changes and clear it on unmount,
	// so a stale FORM does not flash on the next open. The page, not the
	// tabs, owns this: TabPanel unmounts the inactive tab, and a per-tab
	// clear would wipe unsaved edits on every tab switch.
	useEffect(() => {
		fetchGraph(formId);
		return () => {
			clearEditing();
			clearFields();
			clearSteps();
		};
	}, [formId, fetchGraph, clearEditing, clearFields, clearSteps]);

	// Re-sync the working copy on load and after each save, since the server
	// may have changed the slug.
	useEffect(() => {
		if (form) {
			setDraft(draftFrom(form));
		}
	}, [form]);

	const dirty = useMemo<boolean>(() => {
		if (fieldsDirty || stepsDirty) {
			return true;
		}
		if (!form || !draft) {
			return false;
		}
		// Normalize the server side the same way `draftFrom` does, so an old
		// multistep FORM is not reported as changed on open. Empty settings
		// arrive from PHP as `[]`; `asSettingsObject` makes both sides `{}`.
		const rawServerSettings = asSettingsObject(form.settings);
		const baseline = normalizeLegacyMultistep(
			form.displayMode,
			rawServerSettings
		);
		return (
			draft.name !== form.name ||
			draft.slug !== form.slug ||
			draft.status !== form.status ||
			draft.displayMode !== baseline.displayMode ||
			JSON.stringify(asSettingsObject(draft.settings)) !==
				JSON.stringify(asSettingsObject(baseline.settings))
		);
	}, [form, draft, fieldsDirty, stepsDirty]);

	/**
	 * Set while this component is the one navigating away, so the native
	 * beforeunload guard does not ask again right after our own prompt.
	 */
	const leavingDeliberately = useRef(false);

	// The edit lock: this window holds the FORM while it is open. If another
	// window holds it, the lock dialog shows instead of letting this one save.
	const lock = useFormLock(formId, dirty, leavingDeliberately);
	const leaveForList = (): void => {
		leavingDeliberately.current = true;
		navigateToList();
	};

	// Browser guard for leaving the page (closing the tab, typing a URL).
	// Armed only while there are unsaved changes, and silent when this page
	// is reloading itself after its own prompt.
	useEffect(() => {
		if (!dirty) {
			return undefined;
		}
		const handler = (e: BeforeUnloadEvent): void => {
			if (leavingDeliberately.current) {
				return;
			}
			e.preventDefault();
			// Chrome requires returnValue to be set.
			e.returnValue = '';
		};
		window.addEventListener('beforeunload', handler);
		return () => {
			window.removeEventListener('beforeunload', handler);
		};
	}, [dirty]);

	// Fetch the conflict report to warn when this FORM never wins on any of
	// its products. A failed fetch is ignored.
	useEffect(() => {
		let cancelled = false;
		apiFetch<FormConflictReport>({
			path: `/blakol-cfw/v1/forms/${formId}/conflicts`,
		})
			.then((report) => {
				if (!cancelled) {
					setConflictReport(report);
				}
			})
			.catch(() => {
				/* advisory banner only — ignore a failed fetch */
			});
		return () => {
			cancelled = true;
		};
	}, [formId]);

	// Pass the stored mode so a FORM saved on a hidden mode (drawer, full
	// page) still shows its real value in the picker.
	const displayModeOpts = useMemo(
		() => editDisplayModes(form?.displayMode ?? null),
		[form?.displayMode]
	);

	const statusOptions = useMemo(
		() => [
			{ value: 'draft', label: statusLabel('draft') },
			{ value: 'active', label: statusLabel('active') },
			{ value: 'archived', label: statusLabel('archived') },
		],
		[]
	);

	/** Guarded back-to-list — confirms if there are unsaved edits. */
	const handleBack = (): void => {
		if (dirty) {
			// eslint-disable-next-line no-alert
			const leave = window.confirm(
				__(
					'You have unsaved changes. Leave without saving?',
					'blakol-configurator'
				)
			);
			if (!leave) {
				return;
			}
		}
		navigateToList();
	};

	/**
	 * Switch to the other builder view: it is remembered as the author's
	 * choice and a reload opens it. Asks first when there are unsaved changes.
	 */
	const handleSwitchView = (): void => {
		if (!otherView) {
			return;
		}
		// When it cannot open here, say why instead of reloading back into
		// this view.
		const blocked = otherView.blockedMessage();
		if (blocked) {
			setOtherBlocked(blocked);
			return;
		}
		if (
			dirty &&
			// eslint-disable-next-line no-alert
			!window.confirm(otherView.leaveQuestion())
		) {
			return;
		}
		leavingDeliberately.current = true;
		// The reload keeps this window's edit lock.
		lock.handOff();
		otherView.choose();
		window.location.reload();
	};
	const switchLabel = otherView ? otherView.switchLabel() : null;

	const handleSave = async (): Promise<void> => {
		if (!draft || saveInFlight) {
			return;
		}
		if ('' === draft.name.trim()) {
			setSaveError(
				__('Please enter a name for the FORM.', 'blakol-configurator')
			);
			return;
		}
		// A show/hide rule that reads a field placed after its own field:
		// name both fields and save nothing. Read at click time, so it checks
		// the order about to be saved.
		const orderProblem = (
			readStore(STORE_NAME) as unknown as {
				getRuleOrderProblem: () => string | null;
			}
		).getRuleOrderProblem();
		if (orderProblem) {
			setSaveError(orderProblem);
			return;
		}
		setSaveError(null);
		setSaveInFlight(true);
		try {
			// The whole FORM in one request (FORM data, steps and fields), saved
			// all or nothing. On success the store resets from the server's copy
			// and the effects above reset the draft.
			const result = await saveGraph(
				formId,
				{
					name: draft.name.trim(),
					slug: draft.slug.trim(),
					status: draft.status,
					displayMode: draft.displayMode,
					settings: draft.settings,
				},
				lock.windowId
			);
			if (result.ok === false) {
				if ('blakol_cfw_form_locked' === result.code) {
					lock.markLost(result.holder);
					return;
				}
				setSaveError(result.message);
			}
		} finally {
			setSaveInFlight(false);
		}
	};

	// --- Render states -------------------------------------------------

	if (loading && !form) {
		return (
			<div className="blakol-cfw-loading">
				<Spinner />
				<p>{__('Loading FORM…', 'blakol-configurator')}</p>
			</div>
		);
	}

	if (error && !form) {
		return (
			<div className="blakol-cfw-edit">
				<Button variant="secondary" onClick={navigateToList}>
					{__('← Back to FORMs', 'blakol-configurator')}
				</Button>
				<Notice status="error" isDismissible={false}>
					{error}
				</Notice>
			</div>
		);
	}

	if (!form || !draft) {
		return (
			<div className="blakol-cfw-loading">
				<Spinner />
			</div>
		);
	}

	// Multi-step is a setting, not a display mode, so any mode can host it.
	const isMultistep = draft.settings.is_multistep === true;

	const tabs = placeFormTabs([
		{
			name: 'fields',
			title: sprintf(
				/* translators: %d: number of fields in the FORM */
				__('Fields & Steps (%d)', 'blakol-configurator'),
				form.fieldsCount
			),
		},
		{ name: 'settings', title: __('Settings', 'blakol-configurator') },
		{
			name: 'assignments',
			title: __('Assignments', 'blakol-configurator'),
		},
	]);

	return (
		<div className="blakol-cfw-edit">
			<FormLockDialog lock={lock} onBack={leaveForList} />
			<div className="blakol-cfw-edit__topbar">
				<Button variant="tertiary" onClick={handleBack}>
					{__('← Back to FORMs', 'blakol-configurator')}
				</Button>
				<div className="blakol-cfw-edit__topbar-actions">
					{switchLabel && (
						<Button variant="secondary" onClick={handleSwitchView}>
							{switchLabel}
						</Button>
					)}
					{dirty && (
						<span className="blakol-cfw-edit__dirty-hint">
							{__('Unsaved changes', 'blakol-configurator')}
						</span>
					)}
					{sidePane && (
						<Button
							variant={showSidePane ? 'primary' : 'secondary'}
							onClick={() => setShowSidePane((v) => !v)}
							aria-pressed={showSidePane}
						>
							{showSidePane
								? sidePane.hideLabel()
								: sidePane.showLabel()}
						</Button>
					)}
					{formToolbarItems().map((Item, i) => (
						<Item key={i} form={form} dirty={dirty} />
					))}
					<Button
						variant="primary"
						onClick={handleSave}
						isBusy={saving || saveInFlight}
						disabled={
							saving ||
							saveInFlight ||
							!dirty ||
							'' === draft.name.trim() ||
							'held' !== lock.status
						}
					>
						{__('Save', 'blakol-configurator')}
					</Button>
				</div>
			</div>

			{saveError && (
				<Notice status="error" onRemove={() => setSaveError(null)}>
					{saveError}
				</Notice>
			)}

			{otherBlocked && (
				<Notice
					status="warning"
					onRemove={() => setOtherBlocked(null)}
					className="blakol-cfw-edit__flow-blocked"
				>
					{otherBlocked}
				</Notice>
			)}

			{conflictReport?.neverWins && (
				<Notice status="warning" isDismissible={false}>
					{__(
						'This FORM is assigned but never wins — another FORM outranks it on every product it is assigned to. Increase its priority, or change the assignment.',
						'blakol-configurator'
					)}
				</Notice>
			)}

			<div className="blakol-cfw-edit__header">
				<div className="blakol-cfw-edit__name-row">
					<TextControl
						label={__('FORM name', 'blakol-configurator')}
						value={draft.name}
						onChange={(value: string) =>
							setDraft({ ...draft, name: value })
						}
						__next40pxDefaultSize
						__nextHasNoMarginBottom
					/>
					<span
						className={`blakol-cfw-status-badge blakol-cfw-status-badge--${form.status}`}
					>
						{statusLabel(form.status)}
					</span>
				</div>

				<div className="blakol-cfw-edit__meta-row">
					<TextControl
						label={__('Slug', 'blakol-configurator')}
						value={draft.slug}
						onChange={(value: string) =>
							setDraft({ ...draft, slug: value })
						}
						help={__(
							'URL-safe identifier. A collision is auto-resolved with a numeric suffix on save.',
							'blakol-configurator'
						)}
						__next40pxDefaultSize
						__nextHasNoMarginBottom
					/>
					<SelectControl
						label={__('Status', 'blakol-configurator')}
						value={draft.status}
						options={statusOptions}
						onChange={(value: string) =>
							setDraft({
								...draft,
								status: value as FormStatus,
							})
						}
						__next40pxDefaultSize
						__nextHasNoMarginBottom
					/>
					<SelectControl
						label={__('Display mode', 'blakol-configurator')}
						value={draft.displayMode}
						options={displayModeOpts}
						onChange={(value: string) =>
							setDraft({
								...draft,
								displayMode: value as FormDisplayMode,
							})
						}
						__next40pxDefaultSize
						__nextHasNoMarginBottom
					/>
					<ToggleControl
						label={__('Multi-step wizard', 'blakol-configurator')}
						help={__(
							'Split the FORM into multiple steps. Works with every display mode.',
							'blakol-configurator'
						)}
						checked={isMultistep}
						onChange={(on: boolean) =>
							setDraft({
								...draft,
								settings: {
									...draft.settings,
									is_multistep: on,
								},
							})
						}
						__nextHasNoMarginBottom
					/>
				</div>
			</div>

			<div className="blakol-cfw-edit__body">
				<div className="blakol-cfw-edit__main">
					<TabPanel
						className="blakol-cfw-edit__tabs"
						tabs={tabs}
						initialTabName="fields"
					>
						{(tab) => {
							const Added = tabs.find(
								(t) => t.name === tab.name
							)?.component;
							return (
								<div className="blakol-cfw-edit__tab-body">
									{tab.name === 'fields' && (
										<FieldsStepsPanel
											isMultistep={isMultistep}
											formId={formId}
										/>
									)}
									{tab.name === 'settings' && (
										<FormSettingsTab
											settings={draft.settings}
											onChangeSettings={(next) =>
												setDraft({
													...draft,
													settings: next,
												})
											}
											displayMode={draft.displayMode}
											isMultistep={isMultistep}
											settingsDefaults={settingsDefaults}
										/>
									)}
									{tab.name === 'assignments' && (
										<FormAssignmentsTab formId={formId} />
									)}
									{Added && <Added formId={formId} />}
								</div>
							);
						}}
					</TabPanel>
				</div>

				{sidePane && showSidePane && (
					<aside className="blakol-cfw-edit__preview-col">
						{/* The draft, so the pane shows unsaved edits too. */}
						<sidePane.component
							settings={draft.settings}
							displayMode={draft.displayMode}
							onClose={() => setShowSidePane(false)}
						/>
					</aside>
				)}
			</div>
		</div>
	);
}

export default EditFormPage;
