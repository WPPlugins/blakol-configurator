/**
 * The Assignments tab of the FORM editor.
 *
 * - Direct product assignments, read-only here; they are managed from each
 *   product's "Configurator FORMs" box.
 * - Bulk assignment rules: assign the FORM to a category, a tag or every
 *   product, each with its own priority.
 *
 * Loads its data with `apiFetch` directly rather than through the store. The
 * product count and conflict preview come from `GET /forms/:id/conflicts`.
 */

import apiFetch from '@wordpress/api-fetch';
import {
	Button,
	ComboboxControl,
	Notice,
	SelectControl,
	Spinner,
	TextControl,
} from '@wordpress/components';
import { useEffect, useMemo, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';

import type {
	FormAssignmentRow,
	FormConflictProduct,
	FormConflictReport,
	TaxonomyTerm,
} from '../types';

interface FormAssignmentsTabProps {
	formId: number;
}

/** Bulk-rule target types. `product` is managed from the product box. */
const BULK_OBJECT_TYPES = ['category', 'tag', 'all'] as const;
type BulkObjectType = (typeof BULK_OBJECT_TYPES)[number];

/** Default priority for a new bulk rule, the same as the column default. */
const DEFAULT_RULE_PRIORITY = 10;

/** How many conflict products to list before collapsing into "+N more". */
const CONFLICT_PREVIEW_LIMIT = 10;

/**
 * Display label for an assignment target type.
 *
 * @param type Raw objectType from a REST row.
 */
function targetTypeLabel(type: FormAssignmentRow['objectType']): string {
	switch (type) {
		case 'product':
			return __('Product', 'blakol-configurator');
		case 'category':
			return __('Category', 'blakol-configurator');
		case 'tag':
			return __('Tag', 'blakol-configurator');
		case 'all':
		default:
			return __('All products', 'blakol-configurator');
	}
}

/**
 * The WP taxonomy slug backing a bulk object type.
 *
 * @param type Bulk object type.
 */
function taxonomyFor(type: BulkObjectType): string {
	return type === 'tag' ? 'product_tag' : 'product_cat';
}

export function FormAssignmentsTab({
	formId,
}: FormAssignmentsTabProps): JSX.Element {
	const [rows, setRows] = useState<FormAssignmentRow[] | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [report, setReport] = useState<FormConflictReport | null>(null);

	// Add-rule form state.
	const [ruleType, setRuleType] = useState<BulkObjectType>('category');
	const [ruleTermId, setRuleTermId] = useState<string | null>(null);
	const [rulePriority, setRulePriority] = useState<string>(
		String(DEFAULT_RULE_PRIORITY)
	);
	const [terms, setTerms] = useState<Record<string, TaxonomyTerm[]>>({});
	const [busy, setBusy] = useState(false);
	const [actionError, setActionError] = useState<string | null>(null);

	/** Re-fetch the assignment list and the conflict report. */
	const reload = (): void => {
		apiFetch<FormAssignmentRow[]>({
			path: `/blakol-cfw/v1/forms/${formId}/assignments`,
		})
			.then((data) => setRows(data))
			.catch(() => {
				/* keep the stale list rather than blanking the tab */
			});
		apiFetch<FormConflictReport>({
			path: `/blakol-cfw/v1/forms/${formId}/conflicts`,
		})
			.then((data) => setReport(data))
			.catch(() => {
				/* advisory only, ignore */
			});
	};

	// Initial load: the assignments and the conflict report.
	useEffect(() => {
		let cancelled = false;
		setRows(null);
		setError(null);
		setReport(null);
		apiFetch<FormAssignmentRow[]>({
			path: `/blakol-cfw/v1/forms/${formId}/assignments`,
		})
			.then((data) => {
				if (!cancelled) {
					setRows(data);
				}
			})
			.catch((e: unknown) => {
				if (!cancelled) {
					setError(
						e instanceof Error
							? e.message
							: __(
									'Could not load assignments.',
									'blakol-configurator'
								)
					);
				}
			});
		apiFetch<FormConflictReport>({
			path: `/blakol-cfw/v1/forms/${formId}/conflicts`,
		})
			.then((data) => {
				if (!cancelled) {
					setReport(data);
				}
			})
			.catch(() => {
				/* advisory only, ignore */
			});
		return () => {
			cancelled = true;
		};
	}, [formId]);

	// Lazy-load the term list for the selected taxonomy (cached per taxonomy).
	useEffect(() => {
		if (ruleType === 'all') {
			return undefined;
		}
		const taxonomy = taxonomyFor(ruleType);
		if (terms[taxonomy]) {
			return undefined;
		}
		let cancelled = false;
		apiFetch<TaxonomyTerm[]>({
			path: `/blakol-cfw/v1/terms?taxonomy=${taxonomy}`,
		})
			.then((data) => {
				if (!cancelled) {
					setTerms((prev) => ({ ...prev, [taxonomy]: data }));
				}
			})
			.catch(() => {
				/* the picker just stays empty */
			});
		return () => {
			cancelled = true;
		};
	}, [ruleType, terms]);

	const productRows = useMemo(
		() => (rows ?? []).filter((r) => r.objectType === 'product'),
		[rows]
	);
	const bulkRows = useMemo(
		() => (rows ?? []).filter((r) => r.objectType !== 'product'),
		[rows]
	);

	const termOptions = useMemo(() => {
		if (ruleType === 'all') {
			return [];
		}
		const list = terms[taxonomyFor(ruleType)] ?? [];
		return list.map((t) => ({
			value: String(t.id),
			label: sprintf(
				/* translators: 1: term name, 2: product count */
				__('%1$s (%2$d products)', 'blakol-configurator'),
				t.name,
				t.count
			),
		}));
	}, [ruleType, terms]);

	// A rule with the same type and target as an existing one is blocked.
	const isDuplicate = useMemo(() => {
		if (ruleType === 'all') {
			return bulkRows.some((r) => r.objectType === 'all');
		}
		const id = Number(ruleTermId);
		return (
			!!id &&
			bulkRows.some((r) => r.objectType === ruleType && r.objectId === id)
		);
	}, [ruleType, ruleTermId, bulkRows]);

	const handleAddRule = (): void => {
		setActionError(null);
		const body: Record<string, unknown> = {
			object_type: ruleType,
			priority: Number(rulePriority) || DEFAULT_RULE_PRIORITY,
		};
		if (ruleType !== 'all') {
			const id = Number(ruleTermId);
			if (!id) {
				setActionError(
					__('Pick a category or tag first.', 'blakol-configurator')
				);
				return;
			}
			body.object_id = id;
		}
		setBusy(true);
		apiFetch({
			path: `/blakol-cfw/v1/forms/${formId}/assignments`,
			method: 'POST',
			data: body,
		})
			.then(() => {
				setRuleTermId(null);
				setRulePriority(String(DEFAULT_RULE_PRIORITY));
				reload();
			})
			.catch((e: unknown) => {
				setActionError(
					e instanceof Error
						? e.message
						: __('Could not add the rule.', 'blakol-configurator')
				);
			})
			.finally(() => setBusy(false));
	};

	const handleRemove = (row: FormAssignmentRow): void => {
		// eslint-disable-next-line no-alert
		const confirmed = window.confirm(
			sprintf(
				/* translators: %s: the rule's target label */
				__(
					'Remove the bulk rule "%s"? The FORM will stop applying to those products.',
					'blakol-configurator'
				),
				row.label
			)
		);
		if (!confirmed) {
			return;
		}
		setBusy(true);
		setActionError(null);
		apiFetch({
			path: `/blakol-cfw/v1/assignments/${row.id}`,
			method: 'DELETE',
		})
			.then(() => reload())
			.catch((e: unknown) => {
				setActionError(
					e instanceof Error
						? e.message
						: __(
								'Could not remove the rule.',
								'blakol-configurator'
							)
				);
			})
			.finally(() => setBusy(false));
	};

	if (error) {
		return (
			<Notice status="error" isDismissible={false}>
				{error}
			</Notice>
		);
	}

	if (rows === null) {
		return (
			<div className="blakol-cfw-loading">
				<Spinner />
				<p>{__('Loading assignments…', 'blakol-configurator')}</p>
			</div>
		);
	}

	/**
	 * Winner FORM name for a conflict product row.
	 *
	 * @param product Conflict product row.
	 */
	const winnerName = (product: FormConflictProduct): string => {
		const match = product.matched.find(
			(m) => m.formId === product.winnerFormId
		);
		return match ? match.formName : '';
	};

	const addDisabled =
		busy || isDuplicate || (ruleType !== 'all' && !ruleTermId);

	return (
		<div className="blakol-cfw-assignments">
			<p className="blakol-cfw-assignments__intro">
				{__(
					'Where this FORM appears on your store.',
					'blakol-configurator'
				)}
			</p>

			<h3>{__('Direct product assignments', 'blakol-configurator')}</h3>
			{productRows.length === 0 ? (
				<Notice status="info" isDismissible={false}>
					{__(
						'Not assigned to any product directly. Open a product, find the “Configurator FORMs” box, and add this FORM there.',
						'blakol-configurator'
					)}
				</Notice>
			) : (
				<table className="widefat striped blakol-cfw-assignments__table">
					<thead>
						<tr>
							<th>{__('Product', 'blakol-configurator')}</th>
							<th>{__('Priority', 'blakol-configurator')}</th>
							<th>{__('Enabled', 'blakol-configurator')}</th>
						</tr>
					</thead>
					<tbody>
						{productRows.map((row) => (
							<tr key={row.id}>
								<td>{row.label}</td>
								<td>{row.priority}</td>
								<td>
									{row.isEnabled
										? __('Yes', 'blakol-configurator')
										: __('No', 'blakol-configurator')}
								</td>
							</tr>
						))}
					</tbody>
				</table>
			)}
			<p className="blakol-cfw-assignments__hint">
				{__(
					'Direct assignments are managed from each product’s “Configurator FORMs” box.',
					'blakol-configurator'
				)}
			</p>

			<h3>{__('Bulk assignment rules', 'blakol-configurator')}</h3>

			<div className="blakol-cfw-assignments__bulk">
				{bulkRows.length === 0 ? (
					<p>
						{__(
							'No bulk rules yet. Add one below.',
							'blakol-configurator'
						)}
					</p>
				) : (
					<table className="widefat striped blakol-cfw-assignments__table">
						<thead>
							<tr>
								<th>{__('Type', 'blakol-configurator')}</th>
								<th>{__('Target', 'blakol-configurator')}</th>
								<th>{__('Priority', 'blakol-configurator')}</th>
								<th />
							</tr>
						</thead>
						<tbody>
							{bulkRows.map((row) => (
								<tr key={row.id}>
									<td>{targetTypeLabel(row.objectType)}</td>
									<td>{row.label}</td>
									<td>{row.priority}</td>
									<td>
										<Button
											variant="link"
											isDestructive
											disabled={busy}
											onClick={() => handleRemove(row)}
										>
											{__(
												'Remove',
												'blakol-configurator'
											)}
										</Button>
									</td>
								</tr>
							))}
						</tbody>
					</table>
				)}

				<div className="blakol-cfw-assignments__add-rule">
					<SelectControl
						label={__('Apply to', 'blakol-configurator')}
						value={ruleType}
						options={[
							{
								label: __(
									'A product category',
									'blakol-configurator'
								),
								value: 'category',
							},
							{
								label: __(
									'A product tag',
									'blakol-configurator'
								),
								value: 'tag',
							},
							{
								label: __(
									'All products',
									'blakol-configurator'
								),
								value: 'all',
							},
						]}
						onChange={(value: string) => {
							setRuleType(value as BulkObjectType);
							setRuleTermId(null);
							setActionError(null);
						}}
						__next40pxDefaultSize
						__nextHasNoMarginBottom
					/>

					{ruleType !== 'all' && (
						<ComboboxControl
							label={
								ruleType === 'tag'
									? __('Tag', 'blakol-configurator')
									: __('Category', 'blakol-configurator')
							}
							value={ruleTermId}
							options={termOptions}
							onChange={(value) => setRuleTermId(value ?? null)}
							__next40pxDefaultSize
						/>
					)}

					<TextControl
						label={__('Priority', 'blakol-configurator')}
						type="number"
						min={1}
						max={100}
						step={1}
						help={__(
							'Higher wins when several FORMs match the same product.',
							'blakol-configurator'
						)}
						value={rulePriority}
						onChange={(value: string) => setRulePriority(value)}
						__next40pxDefaultSize
						__nextHasNoMarginBottom
					/>

					<Button
						variant="primary"
						disabled={addDisabled}
						isBusy={busy}
						onClick={handleAddRule}
					>
						{__('Add rule', 'blakol-configurator')}
					</Button>

					{isDuplicate && (
						<p className="blakol-cfw-assignments__dup-hint">
							{__(
								'This FORM already has a rule for that target.',
								'blakol-configurator'
							)}
						</p>
					)}
				</div>

				{actionError && (
					<Notice
						status="error"
						onRemove={() => setActionError(null)}
					>
						{actionError}
					</Notice>
				)}

				{report && (
					<p className="blakol-cfw-assignments__count">
						<strong>
							{sprintf(
								/* translators: %d: number of products */
								__(
									'This FORM will be applied to %d product(s).',
									'blakol-configurator'
								),
								report.assignedProductCount
							)}
						</strong>
						{report.capped &&
							' ' +
								__(
									'(sampled at the first 200 products)',
									'blakol-configurator'
								)}
					</p>
				)}

				{report && report.products.length > 0 && (
					<div className="blakol-cfw-assignments__conflicts">
						<p>
							{sprintf(
								/* translators: %d: number of products */
								__(
									'Conflict preview — on %d product(s) this FORM overlaps with another FORM:',
									'blakol-configurator'
								),
								report.products.length
							)}
						</p>
						<ul>
							{report.products
								.slice(0, CONFLICT_PREVIEW_LIMIT)
								.map((product) => (
									<li key={product.productId}>
										{product.productName}
										{' — '}
										{product.winnerFormId === formId
											? __(
													'this FORM wins',
													'blakol-configurator'
												)
											: sprintf(
													/* translators: %s: the winning FORM's name */
													__(
														'“%s” wins; this FORM is shadowed here',
														'blakol-configurator'
													),
													winnerName(product)
												)}
									</li>
								))}
						</ul>
						{report.products.length > CONFLICT_PREVIEW_LIMIT && (
							<p>
								{sprintf(
									/* translators: %d: count of further conflict products */
									__('…and %d more.', 'blakol-configurator'),
									report.products.length -
										CONFLICT_PREVIEW_LIMIT
								)}
							</p>
						)}
					</div>
				)}
			</div>
		</div>
	);
}

export default FormAssignmentsTab;
