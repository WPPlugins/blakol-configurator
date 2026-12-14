/**
 * The product editor's FORM assignment metabox.
 *
 * A small standalone React app, separate from the builder's data store. It
 * reads the boot data PHP prints, loads the FORM list for the "add" picker,
 * and mirrors the assigned ids into a hidden input that
 * `ProductMetaBox::save()` stores when the product is saved.
 */

import apiFetch from '@wordpress/api-fetch';
import {
	Button,
	Flex,
	FlexBlock,
	FlexItem,
	SelectControl,
	Spinner,
	Tooltip,
} from '@wordpress/components';
import * as wpElement from '@wordpress/element';
import { useEffect, useMemo, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';

interface AssignedForm {
	id: number;
	name: string;
	/** `active`, `draft` or `archived` — only an Active FORM renders. */
	status?: string;
}

/** One FORM that matches this product. */
interface ResolutionEntry {
	formId: number;
	formName: string;
	objectType: 'product' | 'category' | 'tag' | 'all';
	/**
	 * The rule that matched, translated on the server, e.g. "Category:
	 * Sunglasses" or "Assigned to ALL products".
	 */
	objectLabel: string;
	priority: number;
}

interface MetaboxBoot {
	productId: number;
	assigned: AssignedForm[];
	fieldName: string;
	restUrl: string;
	restNonce: string;
	builderBaseUrl: string;
	/**
	 * Every FORM that matches this product, winner first, based on saved
	 * assignments.
	 */
	resolution: ResolutionEntry[];
}

/** Subset of the `GET /forms` summary the picker needs. */
interface FormListItem {
	id: number;
	name: string;
	status: string;
}

declare global {
	interface Window {
		blakolCfwProductMetabox?: MetaboxBoot;
	}
}

/**
 * Readable label for a resolution entry's match type.
 *
 * @param type Raw objectType from the resolution payload.
 */
function objectTypeLabel(type: ResolutionEntry['objectType']): string {
	switch (type) {
		case 'product':
			return __('Product-specific', 'blakol-configurator');
		case 'category':
			return __('Category match', 'blakol-configurator');
		case 'tag':
			return __('Tag match', 'blakol-configurator');
		case 'all':
		default:
			return __('All products', 'blakol-configurator');
	}
}

/**
 * Why an assigned FORM is not on the product page, or '' when it is. Only an
 * Active FORM renders.
 *
 * @param status The FORM's status, when known.
 * @return The note.
 */
export function notShownNote(status: string | undefined): string {
	if ('draft' === status) {
		return __(
			'Draft — not shown on the product page until it is Active.',
			'blakol-configurator'
		);
	}
	if ('archived' === status) {
		return __(
			'Archived — not shown on the product page.',
			'blakol-configurator'
		);
	}
	return '';
}

/**
 * The builder URL for one FORM, the same `view=edit&form_id=` route the FORM
 * list opens.
 *
 * @param base   The builder page URL (`boot.builderBaseUrl`).
 * @param formId The FORM.
 * @return The URL.
 */
export function formEditUrl(base: string, formId: number): string {
	const url = new URL(base, window.location.href);
	url.searchParams.set('view', 'edit');
	url.searchParams.set('form_id', String(formId));
	return url.toString();
}

/**
 * An "Edit" link from the product to the FORM's builder. It opens a new tab,
 * so the product editor keeps its unsaved changes.
 *
 * @param props        Component props.
 * @param props.base   The builder page URL.
 * @param props.formId The FORM.
 * @param props.name   The FORM's name, for screen readers.
 */
function EditFormLink({
	base,
	formId,
	name,
}: {
	base: string;
	formId: number;
	name: string;
}): JSX.Element {
	return (
		<Button
			variant="link"
			href={formEditUrl(base, formId)}
			target="_blank"
			rel="noopener noreferrer"
			className="blakol-cfw-metabox__edit"
			aria-label={sprintf(
				/* translators: %s: FORM name */
				__(
					'Edit FORM “%s” (opens in a new tab)',
					'blakol-configurator'
				),
				name
			)}
		>
			{__('Edit', 'blakol-configurator')}
		</Button>
	);
}

function MetaboxApp({ boot }: { boot: MetaboxBoot }): JSX.Element {
	// FORM ids assigned to this product. The hidden input mirrors this set,
	// and the product save stores exactly it.
	const [assignedIds, setAssignedIds] = useState<number[]>(
		boot.assigned.map((f) => f.id)
	);
	// Name lookup, extended as we learn names from the FORM list fetch.
	const [names, setNames] = useState<Record<number, string>>(() => {
		const seed: Record<number, string> = {};
		boot.assigned.forEach((f) => {
			seed[f.id] = f.name;
		});
		return seed;
	});
	// Status lookup: only an Active FORM renders, so a draft or archived one
	// assigned here gets a note.
	const [statuses, setStatuses] = useState<Record<number, string>>(() => {
		const seed: Record<number, string> = {};
		boot.assigned.forEach((f) => {
			if (f.status) {
				seed[f.id] = f.status;
			}
		});
		return seed;
	});
	const [allForms, setAllForms] = useState<FormListItem[] | null>(null);
	const [loadError, setLoadError] = useState<string | null>(null);
	const [picker, setPicker] = useState<string>('');

	// Load every FORM once for the "add" picker. Saving happens with the
	// product.
	useEffect(() => {
		let cancelled = false;
		apiFetch<FormListItem[]>({ path: '/blakol-cfw/v1/forms' })
			.then((forms) => {
				if (cancelled) {
					return;
				}
				setAllForms(forms);
				setNames((prev) => {
					const next = { ...prev };
					forms.forEach((f) => {
						next[f.id] = f.name;
					});
					return next;
				});
				setStatuses((prev) => {
					const next = { ...prev };
					forms.forEach((f) => {
						next[f.id] = f.status;
					});
					return next;
				});
			})
			.catch((e: unknown) => {
				if (cancelled) {
					return;
				}
				const message =
					e instanceof Error
						? e.message
						: __('Could not load FORMs.', 'blakol-configurator');
				setLoadError(message);
			});
		return () => {
			cancelled = true;
		};
	}, []);

	// FORMs not yet assigned — the picker's options.
	const addableOptions = useMemo(() => {
		if (!allForms) {
			return [];
		}
		const available = allForms.filter((f) => !assignedIds.includes(f.id));
		return [
			{
				value: '',
				label: __('— Select a FORM to add —', 'blakol-configurator'),
			},
			...available.map((f) => ({
				value: String(f.id),
				label: f.name,
			})),
		];
	}, [allForms, assignedIds]);

	const addForm = (idStr: string): void => {
		const id = Number(idStr);
		if (!id || assignedIds.includes(id)) {
			return;
		}
		setAssignedIds([...assignedIds, id]);
		setPicker('');
	};

	const removeForm = (id: number): void => {
		setAssignedIds(assignedIds.filter((x) => x !== id));
	};

	return (
		<div className="blakol-cfw-metabox">
			{assignedIds.length === 0 ? (
				<p className="blakol-cfw-metabox__empty">
					{/*
					 * "Directly" matters: the product can still inherit a FORM
					 * from a category or "all products" rule, shown below.
					 */}
					{__(
						'No FORM assigned directly to this product.',
						'blakol-configurator'
					)}
				</p>
			) : (
				<ul className="blakol-cfw-metabox__list">
					{assignedIds.map((id) => (
						<li key={id} className="blakol-cfw-metabox__item">
							{/*
							 * Flex, because this metabox loads no stylesheet of
							 * its own (only `wp-components`), so its classes
							 * style nothing.
							 */}
							<Flex
								justify="space-between"
								align="center"
								gap={2}
							>
								<FlexBlock>
									<span className="blakol-cfw-metabox__name">
										{names[id] ??
											sprintf(
												/* translators: %d: FORM id */
												__(
													'FORM #%d',
													'blakol-configurator'
												),
												id
											)}
									</span>
									{notShownNote(statuses[id]) && (
										<span
											className="blakol-cfw-metabox__not-shown"
											style={{
												display: 'block',
												color: '#996800',
												fontSize: '12px',
											}}
										>
											{notShownNote(statuses[id])}
										</span>
									)}
								</FlexBlock>
								<FlexItem>
									<EditFormLink
										base={boot.builderBaseUrl}
										formId={id}
										name={names[id] ?? `#${id}`}
									/>
								</FlexItem>
								<FlexItem>
									<Button
										variant="link"
										isDestructive
										onClick={() => removeForm(id)}
									>
										{__('Remove', 'blakol-configurator')}
									</Button>
								</FlexItem>
							</Flex>
						</li>
					))}
				</ul>
			)}

			{loadError && (
				<p className="blakol-cfw-metabox__error">{loadError}</p>
			)}

			{allForms === null && !loadError ? (
				<p className="blakol-cfw-metabox__loading">
					<Spinner />
					{__('Loading FORMs…', 'blakol-configurator')}
				</p>
			) : (
				addableOptions.length > 1 && (
					<SelectControl
						label={__('Add a FORM', 'blakol-configurator')}
						value={picker}
						options={addableOptions}
						onChange={(value: string) => {
							setPicker(value);
							addForm(value);
						}}
						__next40pxDefaultSize
						__nextHasNoMarginBottom
					/>
				)
			)}

			{allForms !== null &&
				addableOptions.length <= 1 &&
				assignedIds.length > 0 && (
					<p className="blakol-cfw-metabox__hint">
						{__(
							'All available FORMs are assigned.',
							'blakol-configurator'
						)}
					</p>
				)}

			{allForms !== null && allForms.length === 0 && (
				<p className="blakol-cfw-metabox__hint">
					<a href={boot.builderBaseUrl}>
						{__('Create a FORM first →', 'blakol-configurator')}
					</a>
				</p>
			)}

			{/*
			 * What renders on the product page. Always shown, including when
			 * nothing renders, because a product with no direct assignment can
			 * still inherit a FORM.
			 */}
			<div
				className="blakol-cfw-metabox__resolution"
				style={{
					marginTop: 12,
					paddingTop: 12,
					borderTop: '1px solid #dcdcde',
				}}
			>
				{boot.resolution.length === 0 && (
					<p
						className="blakol-cfw-metabox__resolution-none"
						style={{ margin: 0, color: '#007017' }}
					>
						{__(
							'No configurator renders on this product.',
							'blakol-configurator'
						)}
					</p>
				)}

				{/*
				 * An inherited winner, with the rule that causes it, since
				 * nothing was assigned on this product.
				 */}
				{boot.resolution.length > 0 &&
					boot.resolution[0].objectType !== 'product' && (
						<p
							className="blakol-cfw-metabox__resolution-inherited"
							style={{ margin: '0 0 6px', color: '#8a6d00' }}
						>
							{sprintf(
								/* translators: 1: FORM name, 2: the rule that matched, e.g. "Assigned to ALL products" */
								__(
									'This product has no FORM of its own, but “%1$s” renders here — %2$s.',
									'blakol-configurator'
								),
								boot.resolution[0].formName,
								boot.resolution[0].objectLabel
							)}
						</p>
					)}

				{boot.resolution.length > 0 && (
					<>
						<p
							className="blakol-cfw-metabox__resolution-title"
							style={{ margin: '0 0 6px', fontWeight: 600 }}
						>
							{boot.resolution.length >= 2
								? __(
										'Multiple FORMs match this product',
										'blakol-configurator'
									)
								: __(
										'Renders on this product',
										'blakol-configurator'
									)}{' '}
							<Tooltip
								text={__(
									'When several FORMs match one product the winner is decided by: (1) match type — a product-specific assignment beats a category, a category beats a tag, a tag beats “all products”; (2) then priority — higher wins; (3) then the earliest assignment. Only the winner renders on the product page, and only Active FORMs take part — a Draft or Archived FORM never renders.',
									'blakol-configurator'
								)}
							>
								<span
									className="blakol-cfw-metabox__why"
									tabIndex={0}
									style={{
										textDecoration: 'underline dotted',
										cursor: 'help',
										fontWeight: 400,
									}}
								>
									{__(
										'Why this FORM wins?',
										'blakol-configurator'
									)}
								</span>
							</Tooltip>
						</p>
						<ol
							className="blakol-cfw-metabox__resolution-list"
							style={{
								margin: '0 0 6px',
								paddingInlineStart: 20,
							}}
						>
							{boot.resolution.map((entry, index) => (
								<li
									key={entry.formId}
									className={
										index === 0
											? 'blakol-cfw-metabox__resolution-item is-winner'
											: 'blakol-cfw-metabox__resolution-item'
									}
									style={
										index === 0
											? { fontWeight: 600 }
											: undefined
									}
								>
									{entry.formName}
									{/*
									 * Edit only for an inherited FORM; one assigned
									 * here already has Edit in the list above.
									 */}
									{!assignedIds.includes(entry.formId) && (
										<span
											style={{
												fontWeight: 400,
												marginInlineStart: 4,
											}}
										>
											<EditFormLink
												base={boot.builderBaseUrl}
												formId={entry.formId}
												name={entry.formName}
											/>
										</span>
									)}
									{index === 0 &&
										boot.resolution.length >= 2 && (
											<span
												style={{
													marginInlineStart: 6,
													fontSize: 11,
													textTransform: 'uppercase',
													color: '#007017',
												}}
											>
												{__(
													'Winner',
													'blakol-configurator'
												)}
											</span>
										)}
									<span
										className="blakol-cfw-metabox__resolution-meta"
										style={{
											display: 'block',
											fontWeight: 400,
											color: '#646970',
											fontSize: 12,
										}}
									>
										{sprintf(
											/* translators: 1: the rule that matched, e.g. "Category: Sunglasses", 2: priority value */
											__(
												'%1$s · priority %2$d',
												'blakol-configurator'
											),
											entry.objectLabel ||
												objectTypeLabel(
													entry.objectType
												),
											entry.priority
										)}
									</span>
								</li>
							))}
						</ol>
						<p
							className="blakol-cfw-metabox__resolution-note"
							style={{
								margin: 0,
								color: '#646970',
								fontSize: 12,
							}}
						>
							{__(
								'Based on saved assignments.',
								'blakol-configurator'
							)}
						</p>
					</>
				)}
			</div>

			{/* Mirrors the working set into the product form POST. */}
			<input
				type="hidden"
				name={boot.fieldName}
				value={JSON.stringify(assignedIds)}
			/>
		</div>
	);
}

const boot = window.blakolCfwProductMetabox;
const mountEl = document.getElementById('blakol-cfw-product-metabox-root');

if (boot && mountEl) {
	// Remove the server-rendered hidden input so two inputs with the same
	// name are not posted.
	const seeded = document.getElementById('blakol-cfw-assigned-forms');
	if (seeded) {
		seeded.remove();
	}

	// Use createRoot when available, with render() as the fallback, as the
	// builder entry does.
	const maybeCreateRoot = (
		wpElement as unknown as {
			createRoot?: (target: Element) => {
				render: (node: unknown) => void;
			};
		}
	).createRoot;

	if (typeof maybeCreateRoot === 'function') {
		maybeCreateRoot(mountEl).render(<MetaboxApp boot={boot} />);
	} else {
		const legacyRender = (
			wpElement as unknown as {
				render?: (node: unknown, target: Element) => void;
			}
		).render;
		legacyRender?.(<MetaboxApp boot={boot} />, mountEl);
	}
}

export {};
