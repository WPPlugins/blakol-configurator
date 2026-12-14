/**
 * The builder's landing screen: every FORM in a `@wordpress/dataviews`
 * table with search, sorting and row actions.
 *
 * "Create new FORM" opens `CreateFormModal`. Delete asks first, then calls
 * `DELETE /forms/:id`. Other buttons and row actions come from
 * `../registry`.
 */

import { Button, Notice, Spinner } from '@wordpress/components';
import { useDispatch, useSelect } from '@wordpress/data';
import { DataViews, filterSortAndPaginate } from '@wordpress/dataviews';
import type { Action, Field, View } from '@wordpress/dataviews';
import { useCallback, useEffect, useMemo, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';

import { ComingInPro } from '../components/ComingInPro';
import {
	listButtons,
	otherBuilderView,
	placeListActions,
	replacedFormListFooter,
	type FormListHost,
} from '../registry';
import { STORE_NAME } from '../store';
import type { FormSummary } from '../types';
import { CreateFormModal } from './CreateFormModal';

/** Default DataViews view: table layout, newest `updatedAt` first. */
const DEFAULT_VIEW: View = {
	type: 'table',
	search: '',
	page: 1,
	perPage: 20,
	sort: {
		field: 'updatedAt',
		direction: 'desc',
	},
	fields: ['name', 'status', 'displayMode', 'fieldsCount', 'updatedAt'],
};

/**
 * Translated display label for a `status` value.
 *
 * @param status Raw status string from the REST response.
 */
function statusLabel(status: FormSummary['status']): string {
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
 * Format the ISO-8601 `updatedAt` as a short date in the browser's locale.
 *
 * @param iso ISO-8601 timestamp.
 */
function formatUpdatedAt(iso: string): string {
	try {
		return new Date(iso).toLocaleDateString(undefined, {
			year: 'numeric',
			month: 'short',
			day: 'numeric',
		});
	} catch (e) {
		return iso;
	}
}

/**
 * Navigate to a single-FORM edit view.
 *
 * Usually `history.pushState`, with the App re-rendering from `?view=`.
 * When another builder view would open the FORM it is a real page load.
 *
 * @param formId Form id to edit.
 */
function navigateToEditForm(formId: number): void {
	const url = new URL(window.location.href);
	url.searchParams.set('view', 'edit');
	url.searchParams.set('form_id', String(formId));

	// Another builder view decides whether to mount only at page load, so a
	// pushState would always land here. Load the page for real.
	if (otherBuilderView()?.opensForms()) {
		window.location.assign(url.toString());
		return;
	}

	window.history.pushState({}, '', url.toString());
	// Fire a popstate so the App's route hook re-runs.
	window.dispatchEvent(new PopStateEvent('popstate'));
}

/**
 * The buttons other bundles add, after "Create new FORM".
 *
 * @param props      Component props.
 * @param props.host What their click handlers may call.
 */
function AddedButtons({ host }: { host: FormListHost }): JSX.Element {
	return (
		<>
			{listButtons().map((button, i) => (
				<Button
					key={i}
					variant="secondary"
					onClick={() => button.onClick(host)}
				>
					{button.label}
				</Button>
			))}
		</>
	);
}

/** What shows under the list: its own Pro list, or another bundle's footer. */
function ListFooter(): JSX.Element | null {
	const replaced = replacedFormListFooter();
	if (replaced === undefined) {
		return <ComingInPro />;
	}
	const Footer = replaced;
	return Footer ? <Footer /> : null;
}

export function FormsList(): JSX.Element {
	const [creating, setCreating] = useState(false);
	// A dialog an added button or action opened.
	const [addedModal, setAddedModal] = useState<
		((close: () => void) => JSX.Element) | null
	>(null);

	const { fetchForms, deleteForm } = useDispatch(STORE_NAME) as {
		fetchForms: () => void;
		deleteForm: (
			id: number
		) => Promise<{ ok: true } | { ok: false; message: string }>;
	};

	type FormsSelectors = {
		getForms: () => FormSummary[];
		areFormsLoading: () => boolean;
		getFormsError: () => string | null;
		haveFormsBeenFetched: () => boolean;
	};

	const { forms, loading, error, fetched } = useSelect((select) => {
		const store = select(STORE_NAME) as unknown as FormsSelectors;
		return {
			forms: store.getForms(),
			loading: store.areFormsLoading(),
			error: store.getFormsError(),
			fetched: store.haveFormsBeenFetched(),
		};
	}, []);

	// The "Wins on" column is visible by default.
	const [view, setView] = useState<View>(() => ({
		...DEFAULT_VIEW,
		fields: [...(DEFAULT_VIEW.fields ?? []), 'winsCount'],
	}));

	// Fetch on every mount: the list shows who has each FORM open, which goes
	// stale quickly. The current rows stay on screen while it runs.
	useEffect(() => {
		fetchForms();
	}, [fetchForms]);

	const openCreateFlow = (): void => {
		setCreating(true);
	};

	const closeAddedModal = useCallback((): void => {
		setAddedModal(null);
	}, []);

	const host = useMemo<FormListHost>(
		() => ({
			openForm: navigateToEditForm,
			refresh: fetchForms,
			// Wrapped: a function passed to a state setter is called as an
			// updater.
			showModal: (render) => setAddedModal(() => render),
		}),
		[fetchForms]
	);

	const fields = useMemo<Field<FormSummary>[]>(() => {
		const list: Field<FormSummary>[] = [
			{
				id: 'name',
				label: __('Name', 'blakol-configurator'),
				enableHiding: false,
				enableSorting: true,
				getValue: ({ item }: { item: FormSummary }) => item.name,
				render: ({ item }: { item: FormSummary }) => (
					<>
						<strong>{item.name}</strong>
						{item.editingBy && (
							<span className="blakol-cfw-forms-editing">
								{item.editingBy.self
									? __(
											'Open in another window of yours',
											'blakol-configurator'
										)
									: sprintf(
											/* translators: %s: the name of the user editing the FORM. */
											__(
												'Editing: %s',
												'blakol-configurator'
											),
											item.editingBy.name
										)}
							</span>
						)}
					</>
				),
			},
			{
				id: 'status',
				label: __('Status', 'blakol-configurator'),
				enableSorting: true,
				getValue: ({ item }: { item: FormSummary }) => item.status,
				render: ({ item }: { item: FormSummary }) => (
					<span
						className={`blakol-cfw-status-badge blakol-cfw-status-badge--${item.status}`}
					>
						{statusLabel(item.status)}
					</span>
				),
			},
			{
				id: 'displayMode',
				label: __('Mode', 'blakol-configurator'),
				enableSorting: true,
				getValue: ({ item }: { item: FormSummary }) => item.displayMode,
			},
			{
				id: 'fieldsCount',
				label: __('Fields', 'blakol-configurator'),
				enableSorting: true,
				getValue: ({ item }: { item: FormSummary }) =>
					String(item.fieldsCount),
			},
			{
				id: 'updatedAt',
				label: __('Last updated', 'blakol-configurator'),
				enableSorting: true,
				getValue: ({ item }: { item: FormSummary }) => item.updatedAt,
				render: ({ item }: { item: FormSummary }) =>
					formatUpdatedAt(item.updatedAt),
			},
		];

		// "Wins on": how many products this FORM wins on.
		list.push({
			id: 'winsCount',
			label: __('Wins on', 'blakol-configurator'),
			enableSorting: true,
			getValue: ({ item }: { item: FormSummary }) =>
				String(item.winsCount ?? 0),
			render: ({ item }: { item: FormSummary }) =>
				sprintf(
					/* translators: 1: products won, 2: products assigned */
					__('%1$d of %2$d', 'blakol-configurator'),
					item.winsCount ?? 0,
					item.assignedProductCount ?? 0
				),
		});

		return list;
	}, []);

	const actions = useMemo<Action<FormSummary>[]>(() => {
		const list: Action<FormSummary>[] = [
			{
				id: 'edit',
				label: __('Edit', 'blakol-configurator'),
				isPrimary: true,
				callback: (items) => {
					const target = items[0];
					if (target) {
						navigateToEditForm(target.id);
					}
				},
			},
			{
				id: 'delete',
				label: __('Delete', 'blakol-configurator'),
				supportsBulk: false,
				// Not while someone has it open in the builder.
				isEligible: (item: FormSummary) => !item.editingBy,
				callback: async (items) => {
					const target = items[0];
					if (!target || target.editingBy) {
						return;
					}
					// eslint-disable-next-line no-alert
					const confirmed = window.confirm(
						sprintf(
							/* translators: %s: FORM name */
							__(
								'Delete the FORM "%s"? This action cannot be undone.',
								'blakol-configurator'
							),
							target.name
						)
					);
					if (!confirmed) {
						return;
					}
					const result = await deleteForm(target.id);
					if (result.ok === false) {
						// eslint-disable-next-line no-alert
						window.alert(
							result.message ||
								__(
									'Could not delete this FORM.',
									'blakol-configurator'
								)
						);
					}
				},
			},
		];

		return placeListActions(list, host);
	}, [deleteForm, host]);

	if (error) {
		return (
			<Notice status="error" isDismissible={false}>
				{error}
			</Notice>
		);
	}

	// Show a spinner until the first fetch resolves. This also keeps
	// `<DataViews>` from first rendering with empty data, which can break
	// its layout setup.
	if (!fetched) {
		return (
			<div className="blakol-cfw-loading">
				<Spinner />
				<p>{__('Loading FORMs…', 'blakol-configurator')}</p>
			</div>
		);
	}

	const renderModals = (): JSX.Element | null => {
		if (creating) {
			return (
				<CreateFormModal
					onClose={() => setCreating(false)}
					onCreated={(form) => {
						setCreating(false);
						navigateToEditForm(form.id);
					}}
				/>
			);
		}
		return addedModal ? addedModal(closeAddedModal) : null;
	};

	if (forms.length === 0) {
		return (
			<>
				<div className="blakol-cfw-empty-state">
					<h2>{__('No FORMs yet', 'blakol-configurator')}</h2>
					<p>
						{__(
							'Customisation FORMs let your customers choose options before they add a product to the cart — engraving, lens prescriptions, gift wrap, anything you can express as fields.',
							'blakol-configurator'
						)}
					</p>
					<Button variant="primary" onClick={openCreateFlow}>
						{__('Create your first FORM', 'blakol-configurator')}
					</Button>
					<AddedButtons host={host} />
				</div>
				<ListFooter />
				{renderModals()}
			</>
		);
	}

	const { data: paginatedData, paginationInfo } = filterSortAndPaginate(
		forms,
		view,
		fields
	);

	return (
		<>
			<div className="blakol-cfw-list-header">
				<Button variant="primary" onClick={openCreateFlow}>
					{__('Create new FORM', 'blakol-configurator')}
				</Button>
				<AddedButtons host={host} />
			</div>

			<DataViews<FormSummary>
				data={paginatedData}
				fields={fields}
				view={view}
				onChangeView={setView}
				actions={actions}
				paginationInfo={paginationInfo}
				isLoading={loading}
				defaultLayouts={{ table: {} }}
				search
				searchLabel={__('Search FORMs', 'blakol-configurator')}
				getItemId={(form) => String(form.id)}
			/>

			<ListFooter />

			{renderModals()}
		</>
	);
}

export default FormsList;
