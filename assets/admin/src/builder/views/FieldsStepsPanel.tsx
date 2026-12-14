/**
 * The "Fields & Steps" tab of the Panel view, an accordion.
 *
 * - Multistep on: one collapsible section per step, an "Unassigned" section
 *   and "Add step". Steps can be reordered and fields dragged within and
 *   between steps.
 * - Multistep off: one section listing every field. Reordering never
 *   touches `stepId`.
 *
 * Fields open in {@link FieldModal} and steps in {@link StepModal}. Other
 * bundles add buttons to the step dialog and
 * headers above the sections through `../registry`.
 *
 * Edits stay in the store's working copies and are saved by EditFormPage's
 * Save button. Fields are reordered by native HTML5 drag and drop only.
 */

import { Button, Notice, Spinner } from '@wordpress/components';
import { useDispatch, useSelect } from '@wordpress/data';
import {
	Fragment,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';

import {
	collectFieldReferences,
	type ConditionRefSources,
} from '../conditionRefs';
import { confirmFieldDelete } from '../confirmFieldDelete';
import { ConditionBadge } from '../components/ConditionBadge';
import { PricePill } from '../components/PricePill';
import { addStepToForm } from '../addStep';
import { addedStepActions, addedStepsHeaders } from '../registry';
import { STORE_NAME, createFieldDraft } from '../store';
import type {
	AttributesRouterSidecar,
	FieldDraft,
	FieldTypeCatalogEntry,
	RoutingGraph,
	StepDraft,
} from '../types';
import type { DragHandleProps, DragItemProps } from '../useDragReorder';
import { AddFieldControl } from './fields/AddFieldControl';
import { FieldModal } from './FieldModal';
import type { DropSide } from './fieldDrop';
import { insertBefore, isNoopDrop, moveBefore, sideOf } from './fieldDrop';
import { captureRows, playRows, type RowTops } from './rowFlip';
import { StepModal } from './StepModal';

/** Synthetic section ids for the non-step sections (unique vs step localIds). */
const UNASSIGNED = '__unassigned__';

/** How long a moved step takes to slide to its new place (ms). */
const STEP_MOVE_MS = 380;
const ALL_FIELDS = '__all__';

interface FieldsStepsPanelProps {
	/** Live multistep flag from the EditFormPage draft (owns the toggle). */
	isMultistep: boolean;
	/** Owning FORM id, the key of the collapse-state cache. */
	formId: number;
}

interface StepGroup {
	step: StepDraft;
	fields: FieldDraft[];
}

/**
 * Split fields into per-step groups (in step order) plus an unassigned group,
 * the same way the storefront does.
 *
 * @param steps  Visible steps, in order.
 * @param fields Visible fields, in global order.
 */
function groupFields(
	steps: StepDraft[],
	fields: FieldDraft[]
): { groups: StepGroup[]; unassigned: FieldDraft[] } {
	const stepIds = new Set(steps.map((s) => s.localId));
	return {
		groups: steps.map((step) => ({
			step,
			fields: fields.filter((f) => f.stepId === step.localId),
		})),
		unassigned: fields.filter(
			(f) => f.stepId === null || !stepIds.has(f.stepId)
		),
	};
}

/**
 * Steps in run order for a routed FORM; unchanged for a linear one.
 *
 * A routed FORM's run order lives in the flow graph, and the entry step can
 * sit anywhere in the list. This walks the graph depth-first from the entry,
 * taking each node's outgoing edges by `(order, id)`, the same tie-break the
 * PHP and JS runtimes use.
 *
 * Steps the graph never reaches (unconnected, or new and still without a
 * `key`) follow in their list order. Loops in the graph are allowed and
 * guarded against.
 *
 * @param steps   Visible step drafts, in authoring order.
 * @param routing The stored flow graph, when the FORM has one.
 * @return The steps to display, and whether the order came from the graph.
 */
function flowOrderSteps(
	steps: StepDraft[],
	routing?: RoutingGraph | null
): { ordered: StepDraft[]; isFlowOrder: boolean } {
	const isRouted =
		!!routing && !!routing.entry && (routing.edges?.length ?? 0) > 0;
	if (!isRouted) {
		return { ordered: steps, isFlowOrder: false };
	}

	const graph = routing as RoutingGraph;
	const byKey = new Map<string, StepDraft>();
	steps.forEach((s) => {
		if (s.key) {
			byKey.set(s.key, s);
		}
	});

	const ordered: StepDraft[] = [];
	const seen = new Set<string>();
	const visit = (key: string): void => {
		if (seen.has(key)) {
			return;
		}
		seen.add(key);
		const step = byKey.get(key);
		if (step) {
			ordered.push(step);
		}
		graph.edges
			.filter((e) => e.from === key)
			.sort((a, b) =>
				a.order !== b.order
					? a.order - b.order
					: a.id.localeCompare(b.id)
			)
			.forEach((e) => visit(e.to));
	};
	visit(graph.entry as string);

	steps.forEach((s) => {
		if (!ordered.includes(s)) {
			ordered.push(s);
		}
	});

	return { ordered, isFlowOrder: true };
}

// Collapse state per FORM id, kept at module level so it survives tab
// switches (TabPanel unmounts the inactive tab). A page reload resets it,
// which is fine because step localIds change then too.
const collapseCache = new Map<number, Set<string>>();

export function FieldsStepsPanel({
	isMultistep,
	formId,
}: FieldsStepsPanelProps): JSX.Element {
	type Sel = {
		getVisibleSteps: () => StepDraft[];
		getVisibleFields: () => FieldDraft[];
		getFieldTypeCatalog: () => FieldTypeCatalogEntry[];
		areFieldsLoading: () => boolean;
		areStepsLoading: () => boolean;
		getFieldsError: () => string | null;
		getStepsError: () => string | null;
		getEditingForm: () => { settings?: Record<string, unknown> } | null;
		getFieldDrafts: () => FieldDraft[];
		getStepDrafts: () => StepDraft[];
		getRouting: () => RoutingGraph | null;
		getAttributesRouter: () => AttributesRouterSidecar | null;
	};
	const {
		steps,
		fields,
		catalog,
		loading,
		error,
		routing,
		refFields,
		refSteps,
		refRouting,
		refRouter,
	} = useSelect((select) => {
		const s = select(STORE_NAME) as unknown as Sel;
		// The stored flow graph, if any, which tells a routed FORM from a
		// linear one.
		const raw = s.getEditingForm()?.settings?.routing;
		return {
			steps: s.getVisibleSteps(),
			fields: s.getVisibleFields(),
			catalog: s.getFieldTypeCatalog(),
			loading: s.areFieldsLoading() || s.areStepsLoading(),
			error: s.getFieldsError() || s.getStepsError(),
			routing:
				raw && typeof raw === 'object' ? (raw as RoutingGraph) : null,
			// Where a delete looks for rules reading the field: the working
			// copies, so unsaved changes count too. Selected one by
			// one, because an object built here would be new on every call
			// and re-render on every store change.
			refFields: s.getFieldDrafts(),
			refSteps: s.getStepDrafts(),
			refRouting: s.getRouting(),
			refRouter: s.getAttributesRouter(),
		};
	}, []);
	const refSources = useMemo<ConditionRefSources>(
		() => ({
			fields: refFields,
			steps: refSteps,
			routing: refRouting,
			router: refRouter,
		}),
		[refFields, refSteps, refRouting, refRouter]
	);

	const {
		addFieldLocal,
		deleteFieldLocal,
		duplicateFieldLocal,
		reorderFields,
		addStepLocal,
		reorderSteps,
		updateFieldLocal,
	} = useDispatch(STORE_NAME) as {
		addFieldLocal: (f: FieldDraft) => void;
		deleteFieldLocal: (localId: string) => void;
		duplicateFieldLocal: (source: FieldDraft) => void;
		reorderFields: (order: string[]) => void;
		addStepLocal: (s: StepDraft) => void;
		reorderSteps: (order: string[]) => void;
		updateFieldLocal: (localId: string, patch: Partial<FieldDraft>) => void;
	};

	// The field the editor modal is open for and whether it was created for
	// it. One object, so every caller also decides what Cancel means.
	const [fieldModal, setFieldModal] = useState<{
		localId: string;
		isNew: boolean;
	} | null>(null);
	const [stepModalId, setStepModalId] = useState<string | null>(null);
	// A dialog a step dialog button opened (`addStepAction()`).
	const [stepDialog, setStepDialog] = useState<{
		stepLocalId: string;
		render: (stepLocalId: string, close: () => void) => JSX.Element;
	} | null>(null);
	const [collapsed, setCollapsed] = useState<Set<string>>(
		() => collapseCache.get(formId) ?? new Set()
	);
	// Field localId currently dragged (ref for the closure-capturing drop
	// handlers; the state copy drives the drag highlight).
	const draggingField = useRef<string | null>(null);
	const [dragActive, setDragActive] = useState(false);
	// Section under the cursor during a field drag, for drop feedback and to
	// expand a collapsed section.
	const [dragOverSection, setDragOverSection] = useState<string | null>(null);
	// Where a dragged field will land. The ref is the target the drop uses;
	// the state draws the insertion line. Both are cleared when the drop
	// would change nothing.
	const dropTarget = useRef<{
		stepId: string | null;
		beforeId: string | null;
	} | null>(null);
	const [dropMark, setDropMark] = useState<{
		id: string;
		side: DropSide;
	} | null>(null);

	// Routed FORMs show in graph order (see flowOrderSteps). Every index
	// below refers to `displaySteps`.
	const { ordered: displaySteps, isFlowOrder } = flowOrderSteps(
		steps,
		routing
	);

	// Step localIds in display order — what "before" and "after" mean for a
	// dragged step, and what ↑ / ↓ swap in.
	const stepIds = displaySteps.map((s) => s.localId);

	// A dragged step, set up like the field drag above: handlers read the
	// ref, the state draws. The ⠿ grip starts the drag and the whole step
	// takes the drop.
	const draggingStep = useRef<string | null>(null);
	const [stepDragActive, setStepDragActive] = useState(false);
	const stepDropTarget = useRef<{ beforeId: string | null } | null>(null);
	const [stepDropMark, setStepDropMark] = useState<{
		id: string;
		side: DropSide;
	} | null>(null);

	const endStepDrag = (): void => {
		draggingStep.current = null;
		stepDropTarget.current = null;
		setStepDragActive(false);
		setStepDropMark(null);
	};

	// A step moved by ↑ / ↓ or a drop slides to its new place, lifted above
	// the step it passes. Positions are noted just before the store reorders
	// (`captureRows`) and the slide plays once the new order is drawn
	// (`playRows`).
	const sectionsRef = useRef<HTMLUListElement>(null);
	const stepFlip = useRef<{
		tops: RowTops;
		moved: string;
		at: number;
	} | null>(null);

	useLayoutEffect(() => {
		const flip = stepFlip.current;
		if (!flip) {
			return;
		}
		const moved = playRows(sectionsRef.current, flip.tops, {
			duration: STEP_MOVE_MS,
			lift: flip.moved,
		});
		// If a render comes before the new order is drawn, keep the note for
		// the one that draws it, but never play a stale one.
		if (moved > 0 || Date.now() - flip.at > STEP_MOVE_MS) {
			stepFlip.current = null;
		}
	});

	const reorderStepsAnimated = (order: string[], movedId: string): void => {
		const tops = captureRows(sectionsRef.current);
		stepFlip.current = tops
			? { tops, moved: movedId, at: Date.now() }
			: null;
		reorderSteps(order);
	};

	// Drag handlers for one step. The grip starts the drag; the whole section,
	// header and open body, takes the drop. Its upper half means "before it",
	// its lower half "after it". Field drags are ignored here.
	const stepDragProps = (
		step: StepDraft
	): {
		section: {
			onDragOver: (e: React.DragEvent) => void;
			onDrop: (e: React.DragEvent) => void;
		};
		handle: DragHandleProps & { onDragEnd: () => void };
	} => ({
		section: {
			onDragOver: (e: React.DragEvent) => {
				if (!draggingStep.current) {
					return; // a field drag, or something from outside
				}
				e.preventDefault();
				e.dataTransfer.dropEffect = 'move';
				const r = (
					e.currentTarget as HTMLElement
				).getBoundingClientRect();
				const side = sideOf(e.clientY, r.top, r.height);
				const beforeId = insertBefore(stepIds, step.localId, side);
				const unchanged = isNoopDrop(
					stepIds,
					draggingStep.current,
					beforeId
				);
				stepDropTarget.current = unchanged ? null : { beforeId };
				const next = unchanged ? null : { id: step.localId, side };
				setStepDropMark((prev) =>
					prev === next ||
					(prev &&
						next &&
						prev.id === next.id &&
						prev.side === next.side)
						? prev
						: next
				);
			},
			onDrop: (e: React.DragEvent) => {
				const moved = draggingStep.current;
				if (!moved) {
					return;
				}
				e.preventDefault();
				const target = stepDropTarget.current;
				endStepDrag();
				if (target) {
					reorderStepsAnimated(
						moveBefore(stepIds, moved, target.beforeId),
						moved
					);
				}
			},
		},
		handle: {
			draggable: true,
			onDragStart: (e: React.DragEvent) => {
				draggingStep.current = step.localId;
				stepDropTarget.current = null;
				e.dataTransfer.effectAllowed = 'move';
				try {
					// Firefox won't start a drag without some data.
					e.dataTransfer.setData('text/plain', step.localId);
				} catch (err) {
					/* some browsers throw on setData here; non-fatal */
				}
				// Use the step's header as the drag image, held where it was
				// grabbed; otherwise the image is the bare ⠿ glyph.
				const head = (e.currentTarget as HTMLElement).closest(
					'.blakol-cfw-fsa__section-head'
				);
				if (head instanceof HTMLElement) {
					const r = head.getBoundingClientRect();
					e.dataTransfer.setDragImage(
						head,
						e.clientX - r.left,
						e.clientY - r.top
					);
				}
				// Next frame, so the drag image is taken before the row dims.
				window.requestAnimationFrame(() => {
					if (draggingStep.current === step.localId) {
						setStepDragActive(true);
					}
				});
			},
			onDragEnd: endStepDrag,
		},
	});

	// ↑ / ↓ on a step moves it one place, the keyboard way to reorder steps.
	const moveStep = (localId: string, delta: -1 | 1): void => {
		const order = stepIds.slice();
		const i = order.indexOf(localId);
		const j = i + delta;
		if (i < 0 || j < 0 || j >= order.length) {
			return;
		}
		[order[i], order[j]] = [order[j], order[i]];
		reorderStepsAnimated(order, localId);
	};

	const typeLabel = (type: string): string =>
		catalog.find((c) => c.type === type)?.label ?? type;

	const { groups, unassigned } = groupFields(displaySteps, fields);

	// Field localIds in display order (steps, then unassigned; or the flat
	// list), which decides when ↑ / ↓ are enabled.
	const flatOrder = isMultistep
		? [
				...groups.flatMap((g) => g.fields.map((f) => f.localId)),
				...unassigned.map((f) => f.localId),
			]
		: fields.map((f) => f.localId);

	// ↑ / ↓ moves a field within its section and, at a section edge, into the
	// next section (changing stepId), so fields can be moved without a mouse.
	// Commits the same way a drop does: global order plus stepId.
	const moveField = (field: FieldDraft, delta: -1 | 1): void => {
		if (!isMultistep) {
			const order = fields.map((f) => f.localId);
			const i = order.indexOf(field.localId);
			const j = i + delta;
			if (i < 0 || j < 0 || j >= order.length) {
				return;
			}
			[order[i], order[j]] = [order[j], order[i]];
			reorderFields(order);
			return;
		}
		// Sections in display order: each step, then the unassigned bucket.
		const seq: Array<{ stepId: string | null; ids: string[] }> = [
			...groups.map((g) => ({
				stepId: g.step.localId,
				ids: g.fields.map((f) => f.localId),
			})),
			{ stepId: null, ids: unassigned.map((f) => f.localId) },
		];
		let si = -1;
		let fi = -1;
		seq.forEach((sec, s) => {
			const idx = sec.ids.indexOf(field.localId);
			if (idx >= 0) {
				si = s;
				fi = idx;
			}
		});
		if (si < 0) {
			return;
		}
		const sec = seq[si];
		let newStepId = sec.stepId;
		if (delta === -1) {
			if (fi > 0) {
				[sec.ids[fi], sec.ids[fi - 1]] = [sec.ids[fi - 1], sec.ids[fi]];
			} else if (si > 0) {
				sec.ids.splice(fi, 1);
				seq[si - 1].ids.push(field.localId);
				newStepId = seq[si - 1].stepId;
			} else {
				return;
			}
		} else if (fi < sec.ids.length - 1) {
			[sec.ids[fi], sec.ids[fi + 1]] = [sec.ids[fi + 1], sec.ids[fi]];
		} else if (si < seq.length - 1) {
			sec.ids.splice(fi, 1);
			seq[si + 1].ids.unshift(field.localId);
			newStepId = seq[si + 1].stepId;
		} else {
			return;
		}
		if (newStepId !== sec.stepId) {
			updateFieldLocal(field.localId, { stepId: newStepId });
		}
		const order: string[] = [];
		seq.forEach((s) => s.ids.forEach((id) => order.push(id)));
		reorderFields(order);
	};

	const toggleCollapsed = (id: string): void => {
		setCollapsed((prev) => {
			const next = new Set(prev);
			if (next.has(id)) {
				next.delete(id);
			} else {
				next.add(id);
			}
			collapseCache.set(formId, next);
			return next;
		});
	};

	// Expand a collapsed section a field is dragged over, so it can take the
	// drop.
	const expandSection = (id: string): void => {
		setCollapsed((prev) => {
			if (!prev.has(id)) {
				return prev;
			}
			const next = new Set(prev);
			next.delete(id);
			collapseCache.set(formId, next);
			return next;
		});
	};

	/**
	 * Add a new field into `stepId` (null = unassigned / non-multistep).
	 * @param entry
	 * @param stepId
	 */
	const handleAdd = (
		entry: FieldTypeCatalogEntry,
		stepId: string | null
	): void => {
		const draft = createFieldDraft(entry.type, entry.defaultConfig, stepId);
		addFieldLocal(draft);
		setFieldModal({ localId: draft.localId, isNew: true });
	};

	const handleDuplicate = (field: FieldDraft): void => {
		duplicateFieldLocal(field);
	};

	const handleDelete = (localId: string): void => {
		const target = fields.find((f) => f.localId === localId);
		if (
			!confirmFieldDelete(
				!!target && target.type === 'section',
				collectFieldReferences(refSources, localId)
			)
		) {
			return;
		}
		deleteFieldLocal(localId);
		if (fieldModal?.localId === localId) {
			setFieldModal(null);
		}
	};

	const handleAddStep = (): void => {
		// In a FORM with fields and no steps, the fields become step one and
		// the new step is step two (`addStepToForm`). This view does not edit
		// the flow graph, so the graph actions are no-ops.
		addStepToForm(
			{ steps, fields, routing: null },
			{
				addStepLocal,
				updateFieldLocal,
				setEntryLocal: () => {},
				addEdgeLocal: () => {},
			},
			(n) =>
				sprintf(
					/* translators: %d: next step number */
					__('Step %d', 'blakol-configurator'),
					n
				)
		);
	};

	/**
	 * Flatten the groups and the unassigned fields back into one global field
	 * order and send it to the store. `sort_order` is global; the storefront
	 * regroups by stepId keeping this order. Multistep only.
	 *
	 * @param nextGroups   Per-step ordered field lists, in step order.
	 * @param nextUnassign Trailing unassigned fields.
	 */
	const commitOrder = (
		nextGroups: StepGroup[],
		nextUnassign: FieldDraft[]
	): void => {
		const order: string[] = [];
		nextGroups.forEach((g) =>
			g.fields.forEach((f) => order.push(f.localId))
		);
		nextUnassign.forEach((f) => order.push(f.localId));
		reorderFields(order);
	};

	/** Clear all field drag state (drop, cancel or drag end). */
	const endFieldDrag = (): void => {
		draggingField.current = null;
		dropTarget.current = null;
		setDragActive(false);
		setDragOverSection(null);
		setDropMark(null);
	};

	/**
	 * Move the dragged field into `targetStepId` (null = unassigned), before
	 * `beforeFieldLocalId` (or at the end when null). Multistep path.
	 *
	 * @param targetStepId       Destination step localId, or null.
	 * @param beforeFieldLocalId Insert before this field, or null = end.
	 */
	const dropField = (
		targetStepId: string | null,
		beforeFieldLocalId: string | null
	): void => {
		const moved = draggingField.current;
		endFieldDrag();
		if (!moved || moved === beforeFieldLocalId) {
			return;
		}
		const movedField = fields.find((f) => f.localId === moved);
		if (!movedField) {
			return;
		}

		const g = groupFields(displaySteps, fields);
		const nextGroups: StepGroup[] = g.groups.map((grp) => ({
			step: grp.step,
			fields: grp.fields.filter((f) => f.localId !== moved),
		}));
		let nextUnassign = g.unassigned.filter((f) => f.localId !== moved);

		if (targetStepId === null) {
			const idx =
				beforeFieldLocalId === null
					? nextUnassign.length
					: nextUnassign.findIndex(
							(f) => f.localId === beforeFieldLocalId
						);
			const at = idx < 0 ? nextUnassign.length : idx;
			nextUnassign = [
				...nextUnassign.slice(0, at),
				movedField,
				...nextUnassign.slice(at),
			];
		} else {
			const grp = nextGroups.find((x) => x.step.localId === targetStepId);
			if (!grp) {
				return;
			}
			const idx =
				beforeFieldLocalId === null
					? grp.fields.length
					: grp.fields.findIndex(
							(f) => f.localId === beforeFieldLocalId
						);
			const at = idx < 0 ? grp.fields.length : idx;
			grp.fields = [
				...grp.fields.slice(0, at),
				movedField,
				...grp.fields.slice(at),
			];
		}

		updateFieldLocal(moved, { stepId: targetStepId });
		commitOrder(nextGroups, nextUnassign);
	};

	/**
	 * Drop without multistep: move the dragged field before `beforeId` (null
	 * means the end) in the global order. Leaves stepId alone, so the step
	 * assignments return when multistep is switched back on.
	 *
	 * @param beforeId Insert before this field, or null = end.
	 */
	const dropFlat = (beforeId: string | null): void => {
		const moved = draggingField.current;
		endFieldDrag();
		if (!moved || moved === beforeId) {
			return;
		}
		reorderFields(
			moveBefore(
				fields.map((f) => f.localId),
				moved,
				beforeId
			)
		);
	};

	/** Land the dragged field wherever the insertion line says. */
	const commitFieldDrop = (): void => {
		const target = dropTarget.current;
		if (!target) {
			endFieldDrag();
			return;
		}
		if (isMultistep) {
			dropField(target.stepId, target.beforeId);
		} else {
			dropFlat(target.beforeId);
		}
	};

	/**
	 * Record where a drop would land and draw the line for it. A drop that
	 * would leave the field where it is shows no line and does nothing.
	 *
	 * @param stepId     Section the drop targets (null = unassigned / flat).
	 * @param beforeId   Field to insert before, or null = end of section.
	 * @param mark       Row + side to draw the line on, or null for none.
	 * @param sectionIds The section's top-level field ids, in display order.
	 */
	const markDrop = (
		stepId: string | null,
		beforeId: string | null,
		mark: { id: string; side: DropSide } | null,
		sectionIds: string[]
	): void => {
		const unchanged = isNoopDrop(
			sectionIds,
			draggingField.current,
			beforeId
		);
		dropTarget.current = unchanged ? null : { stepId, beforeId };
		const next = unchanged ? null : mark;
		setDropMark((prev) =>
			prev === next ||
			(prev && next && prev.id === next.id && prev.side === next.side)
				? prev
				: next
		);
	};

	/**
	 * One field row. `dragProps` differ by mode; the markup is shared.
	 * The row is the drop target and the ⠿ grip the drag source; see
	 * `useDragReorder` for why they must be different elements.
	 * @param field
	 * @param dragProps
	 * @param handleProps
	 * @param extraClass
	 */
	const renderFieldRow = (
		field: FieldDraft,
		dragProps: DragItemProps,
		handleProps: DragHandleProps,
		extraClass: string
	): JSX.Element => {
		const classes = ['blakol-cfw-fsa__field', extraClass]
			.filter(Boolean)
			.join(' ');
		const gi = flatOrder.indexOf(field.localId);
		const canUp = gi > 0;
		const canDown = gi >= 0 && gi < flatOrder.length - 1;
		return (
			<li key={field.localId} className={classes} {...dragProps}>
				<span
					className="blakol-cfw-fsa__field-handle"
					aria-hidden="true"
					title={__('Drag to reorder', 'blakol-configurator')}
					{...handleProps}
				>
					⠿
				</span>
				<button
					type="button"
					className="blakol-cfw-fsa__field-main"
					onClick={() =>
						setFieldModal({
							localId: field.localId,
							isNew: false,
						})
					}
				>
					<span className="blakol-cfw-fsa__field-label">
						{field.label ||
							field.key ||
							__('(untitled field)', 'blakol-configurator')}
					</span>
					<span className="blakol-cfw-fsa__field-meta">
						{sprintf(
							/* translators: 1: field key, 2: field type label */
							__('%1$s · %2$s', 'blakol-configurator'),
							field.key,
							typeLabel(field.type)
						)}
						<ConditionBadge conditions={field.conditions} />
						<PricePill pricing={field.pricing} />
					</span>
				</button>
				<span className="blakol-cfw-fsa__field-actions">
					<Button
						variant="tertiary"
						disabled={!canUp}
						onClick={() => moveField(field, -1)}
						aria-label={sprintf(
							/* translators: %s: field label/key */
							__('Move %s up', 'blakol-configurator'),
							field.label || field.key
						)}
					>
						↑
					</Button>
					<Button
						variant="tertiary"
						disabled={!canDown}
						onClick={() => moveField(field, 1)}
						aria-label={sprintf(
							/* translators: %s: field label/key */
							__('Move %s down', 'blakol-configurator'),
							field.label || field.key
						)}
					>
						↓
					</Button>
					<Button
						variant="tertiary"
						onClick={() => handleDuplicate(field)}
						aria-label={sprintf(
							/* translators: %s: field label/key */
							__('Duplicate %s', 'blakol-configurator'),
							field.label || field.key
						)}
					>
						⧉
					</Button>
					<Button
						variant="tertiary"
						isDestructive
						onClick={() => handleDelete(field.localId)}
						aria-label={sprintf(
							/* translators: %s: field label/key */
							__('Delete %s', 'blakol-configurator'),
							field.label || field.key
						)}
					>
						✕
					</Button>
				</span>
			</li>
		);
	};

	// Drag handlers for one field row in both modes (within a section, and
	// between steps when multistep). The ⠿ grip starts the drag; the row takes
	// the drop. Its upper half means "before it", its lower half "after it",
	// and the insertion line shows which.
	const panelRowProps = (
		field: FieldDraft,
		sectionStepId: string | null,
		sectionIds: string[]
	): { row: DragItemProps; handle: DragHandleProps } => ({
		row: {
			'data-cfw-drag-row': true,
			'data-cfw-dragging': draggingField.current === field.localId,
			onDragEnd: endFieldDrag,
			onDragOver: (e: React.DragEvent) => {
				if (!draggingField.current) {
					return; // a step drag, or something from outside
				}
				e.preventDefault();
				e.dataTransfer.dropEffect = 'move';
				const r = (
					e.currentTarget as HTMLElement
				).getBoundingClientRect();
				const side = sideOf(e.clientY, r.top, r.height);
				markDrop(
					sectionStepId,
					insertBefore(sectionIds, field.localId, side),
					{ id: field.localId, side },
					sectionIds
				);
			},
			onDrop: (e: React.DragEvent) => {
				if (!draggingField.current) {
					return;
				}
				e.preventDefault();
				e.stopPropagation();
				commitFieldDrop();
			},
		},
		handle: {
			draggable: true,
			onDragStart: (e: React.DragEvent) => {
				draggingField.current = field.localId;
				dropTarget.current = null;
				e.dataTransfer.effectAllowed = 'move';
				try {
					// Firefox won't start a drag without some data.
					e.dataTransfer.setData('text/plain', field.localId);
				} catch (err) {
					/* some browsers throw on setData here; non-fatal */
				}
				// Use the whole row as the drag image, held where it was
				// grabbed; otherwise the image is the bare ⠿ glyph.
				const row = (e.currentTarget as HTMLElement).closest(
					'[data-cfw-drag-row]'
				);
				if (row instanceof HTMLElement) {
					const r = row.getBoundingClientRect();
					e.dataTransfer.setDragImage(
						row,
						e.clientX - r.left,
						e.clientY - r.top
					);
				}
				// Next frame, so the drag image is taken before the row dims.
				// Skipped when the drag has already ended.
				window.requestAnimationFrame(() => {
					if (draggingField.current === field.localId) {
						setDragActive(true);
					}
				});
			},
		},
	});

	/**
	 * A collapsible section: a step, the unassigned fields, or the single
	 * section of a FORM without steps.
	 * @param opts
	 * @param opts.id
	 * @param opts.title
	 * @param opts.stepFields
	 * @param opts.stepId
	 * @param opts.step
	 * @param opts.stepIndex
	 */
	const renderSection = (opts: {
		id: string;
		title: string;
		stepFields: FieldDraft[];
		stepId: string | null;
		/** Set for a real step; its header then gets reorder and edit. */
		step?: StepDraft;
		stepIndex?: number;
	}): JSX.Element => {
		const { id, title, stepFields, stepId, step, stepIndex } = opts;
		// Steps are reordered here only when no flow graph sets their order.
		const reorderable =
			!!step && typeof stepIndex === 'number' && !isFlowOrder;
		const stepDrag = reorderable && step ? stepDragProps(step) : null;
		const isOpen = !collapsed.has(id);
		// During a field drag the section under the cursor is highlighted and,
		// if collapsed, expands so it can take the drop.
		const fieldDragOver = dragActive && dragOverSection === id;
		const sectionClasses = [
			'blakol-cfw-fsa__section',
			stepDragActive && draggingStep.current === id
				? 'is-step-dragging'
				: '',
			stepDropMark && stepDropMark.id === id
				? `is-drop-${stepDropMark.side}`
				: '',
			fieldDragOver ? 'is-field-over' : '',
		]
			.filter(Boolean)
			.join(' ');
		// The section's top-level rows in display order. Children of a Section
		// field show nested under it and are not draggable here.
		const topIds = stepFields
			.filter((f) => f.parentFieldId === null)
			.map((f) => f.localId);

		// A step header takes a dropped field at the end of its section.
		const onHeadDragOver =
			isMultistep && dragActive
				? (e: React.DragEvent): void => {
						if (!draggingField.current) {
							return;
						}
						e.preventDefault();
						if (dragOverSection !== id) {
							setDragOverSection(id);
						}
						if (!isOpen) {
							expandSection(id);
						}
						markDrop(stepId, null, null, topIds);
					}
				: undefined;
		const onHeadDrop =
			isMultistep && dragActive
				? (e: React.DragEvent): void => {
						if (!draggingField.current) {
							return;
						}
						e.preventDefault();
						commitFieldDrop();
					}
				: undefined;

		// One top-level, draggable field row. A group's fields show read-only.
		const rowFor = (f: FieldDraft): JSX.Element => {
			const p = panelRowProps(f, stepId, topIds);
			const rowCls = [
				draggingField.current === f.localId ? 'is-dragging' : '',
				dropMark && dropMark.id === f.localId
					? `is-drop-${dropMark.side}`
					: '',
			]
				.filter(Boolean)
				.join(' ');
			return renderFieldRow(f, p.row, p.handle, rowCls);
		};

		return (
			<li
				key={id}
				data-row-key={id}
				className={sectionClasses}
				{...(stepDrag ? stepDrag.section : {})}
			>
				<div
					className="blakol-cfw-fsa__section-head"
					onDragOver={onHeadDragOver}
					onDrop={onHeadDrop}
				>
					<button
						type="button"
						className="blakol-cfw-fsa__toggle"
						onClick={() => toggleCollapsed(id)}
						aria-expanded={isOpen}
					>
						<span
							className="blakol-cfw-fsa__chevron"
							aria-hidden="true"
						>
							{isOpen ? '▾' : '▸'}
						</span>
						<span className="blakol-cfw-fsa__section-title">
							{title}
						</span>
						{/* Marks the step a routed FORM starts at. */}
						{!!routing?.entry &&
							!!step?.key &&
							step.key === routing.entry && (
								<span className="blakol-cfw-fsa__entry-badge">
									{__('Entry', 'blakol-configurator')}
								</span>
							)}
					</button>
					<span className="blakol-cfw-fsa__count">
						{sprintf(
							/* translators: %d: number of fields in the section */
							_n(
								'%d field',
								'%d fields',
								stepFields.length,
								'blakol-configurator'
							),
							stepFields.length
						)}
					</span>
					{step && typeof stepIndex === 'number' && (
						<>
							<span
								className={
									// Switched off when a flow graph sets the order.
									isFlowOrder
										? 'blakol-cfw-fsa__drag blakol-cfw-fsa__drag--off'
										: 'blakol-cfw-fsa__drag'
								}
								// The ↑ / ↓ buttons are the accessible way
								// to reorder.
								aria-hidden="true"
								title={__(
									'Drag to reorder step',
									'blakol-configurator'
								)}
								{...(stepDrag ? stepDrag.handle : {})}
							>
								⠿
							</span>
							{reorderable && (
								<>
									<Button
										variant="tertiary"
										disabled={stepIndex === 0}
										onClick={() =>
											moveStep(step.localId, -1)
										}
										aria-label={sprintf(
											/* translators: %s: step title */
											__(
												'Move %s up',
												'blakol-configurator'
											),
											title
										)}
									>
										↑
									</Button>
									<Button
										variant="tertiary"
										disabled={
											stepIndex === stepIds.length - 1
										}
										onClick={() =>
											moveStep(step.localId, 1)
										}
										aria-label={sprintf(
											/* translators: %s: step title */
											__(
												'Move %s down',
												'blakol-configurator'
											),
											title
										)}
									>
										↓
									</Button>
								</>
							)}
							<Button
								variant="secondary"
								onClick={() => setStepModalId(step.localId)}
							>
								{__('Edit step', 'blakol-configurator')}
							</Button>
						</>
					)}
				</div>

				{isOpen && (
					<div
						className={`blakol-cfw-fsa__section-body${
							dragActive ? ' is-drag-active' : ''
						}`}
						onDragOver={(e: React.DragEvent) => {
							if (!draggingField.current) {
								return;
							}
							e.preventDefault();
							if (dragOverSection !== id) {
								setDragOverSection(id);
							}
							const t = e.target as HTMLElement;
							// Rows mark their own spot, and a gap between rows
							// keeps the last mark. Only below the list, or in
							// an empty section, does a drop mean "at the end".
							if (t.closest('.blakol-cfw-fsa__fields')) {
								return;
							}
							const last = topIds[topIds.length - 1];
							markDrop(
								stepId,
								null,
								last ? { id: last, side: 'after' } : null,
								topIds
							);
						}}
						onDrop={(e: React.DragEvent) => {
							if (!draggingField.current) {
								return;
							}
							e.preventDefault();
							commitFieldDrop();
						}}
					>
						{stepFields.length === 0 ? (
							<p className="blakol-cfw-fsa__empty">
								{isMultistep
									? __(
											'No fields yet — add one below, or drag fields here.',
											'blakol-configurator'
										)
									: __(
											'No fields yet — add one below.',
											'blakol-configurator'
										)}
							</p>
						) : (
							<ul className="blakol-cfw-fsa__fields">
								{stepFields
									.filter((f) => f.parentFieldId === null)
									.map((f) => {
										if (f.type !== 'section') {
											return rowFor(f);
										}
										// A Section's children, nested and
										// read-only. Clicking one opens the
										// editor.
										const kids = stepFields.filter(
											(c) => c.parentFieldId === f.localId
										);
										return (
											<Fragment key={f.localId}>
												{rowFor(f)}
												<li className="blakol-cfw-fsa__section-kids">
													{kids.length === 0 ? (
														<span className="blakol-cfw-fsa__section-empty">
															{__(
																'No fields in this section yet.',
																'blakol-configurator'
															)}
														</span>
													) : (
														<ul className="blakol-cfw-fsa__child-list">
															{kids.map((c) => (
																<li
																	key={
																		c.localId
																	}
																	className="blakol-cfw-fsa__child"
																>
																	<button
																		type="button"
																		className="blakol-cfw-fsa__field-main"
																		onClick={() =>
																			setFieldModal(
																				{
																					localId:
																						c.localId,
																					isNew: false,
																				}
																			)
																		}
																	>
																		<span className="blakol-cfw-fsa__field-label">
																			{c.label ||
																				c.key ||
																				__(
																					'(untitled field)',
																					'blakol-configurator'
																				)}
																		</span>
																		<span className="blakol-cfw-fsa__field-meta">
																			{typeLabel(
																				c.type
																			)}
																			<ConditionBadge
																				conditions={
																					c.conditions
																				}
																			/>
																			<PricePill
																				pricing={
																					c.pricing
																				}
																			/>
																		</span>
																	</button>
																</li>
															))}
														</ul>
													)}
												</li>
											</Fragment>
										);
									})}
							</ul>
						)}
						<div className="blakol-cfw-fsa__add">
							<AddFieldControl
								onAdd={(entry) => handleAdd(entry, stepId)}
							/>
						</div>
					</div>
				)}
			</li>
		);
	};

	if (loading) {
		return (
			<div className="blakol-cfw-loading">
				<Spinner />
				<p>{__('Loading…', 'blakol-configurator')}</p>
			</div>
		);
	}

	return (
		<div className="blakol-cfw-fsa">
			{isMultistep && (
				<div className="blakol-cfw-fsa__toolbar">
					<Button variant="primary" onClick={handleAddStep}>
						{__('Add step', 'blakol-configurator')}
					</Button>
				</div>
			)}

			{error && (
				<Notice status="error" isDismissible={false}>
					{error}
				</Notice>
			)}

			{isMultistep &&
				steps.length > 0 &&
				addedStepsHeaders().map((Header, i) => (
					<Header key={i} steps={steps} />
				))}

			<ul className="blakol-cfw-fsa__list" ref={sectionsRef}>
				{isMultistep
					? [
							...groups.map(({ step, fields: sf }, index) =>
								renderSection({
									id: step.localId,
									title:
										step.title ||
										sprintf(
											/* translators: 1: step number, 2: total steps */
											__(
												'Step %1$d of %2$d',
												'blakol-configurator'
											),
											index + 1,
											steps.length
										),
									stepFields: sf,
									stepId: step.localId,
									step,
									stepIndex: index,
								})
							),
							renderSection({
								id: UNASSIGNED,
								title: __(
									'Unassigned fields',
									'blakol-configurator'
								),
								stepFields: unassigned,
								stepId: null,
							}),
						]
					: renderSection({
							id: ALL_FIELDS,
							title: __('Fields', 'blakol-configurator'),
							stepFields: fields,
							stepId: null,
						})}
			</ul>

			{fieldModal && (
				<FieldModal
					fieldLocalId={fieldModal.localId}
					isNew={fieldModal.isNew}
					onClose={() => setFieldModal(null)}
				/>
			)}

			{stepModalId && (
				<StepModal
					stepLocalId={stepModalId}
					onClose={() => setStepModalId(null)}
					actions={addedStepActions().map((action) => ({
						label: action.label,
						onClick: () => {
							setStepModalId(null);
							setStepDialog({
								stepLocalId: stepModalId,
								render: action.dialog,
							});
						},
					}))}
				/>
			)}

			{stepDialog &&
				stepDialog.render(stepDialog.stepLocalId, () =>
					setStepDialog(null)
				)}
		</div>
	);
}

export default FieldsStepsPanel;
