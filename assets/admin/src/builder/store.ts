/**
 * The admin builder's `@wordpress/data` store: the FORM list, the FORM being
 * edited with its fields, steps and flow graph, and the save flush.
 *
 * Registered as `blakol/cfw`, namespaced like core stores (`wc/admin`,
 * `core/notices`).
 */

import apiFetch from '@wordpress/api-fetch';
import {
	createReduxStore,
	createSelector,
	register,
	type StoreDescriptor,
} from '@wordpress/data';

import {
	collectFieldReferences,
	pruneFieldFromCondition,
	repointFieldInCondition,
	type FieldReferences,
} from './conditionRefs';
import { describeOutOfOrderRules, findOutOfOrderRules } from './conditionOrder';
import { leftLockWindows } from './formLock';
import { asSettingsObject } from './settingsBlob';
import type {
	AttributeOption,
	AttributesRouterGroup,
	AttributesRouterSidecar,
	BlakolCfwAdminBoot,
	FieldCondition,
	FieldConditionGroup,
	FieldConditionNode,
	FieldDetail,
	FieldDraft,
	FieldPricing,
	FormDetail,
	FormGraph,
	FormLockHolder,
	FormSummary,
	PerOptionPricingEntry,
	RoutingEdge,
	RoutingGraph,
	StepBranching,
	StepDetail,
	StepDraft,
} from './types';

export const STORE_NAME = 'blakol/cfw';

/**
 * Action-type discriminants. Plain string constants rather than enum
 * so they minify well and survive across module boundaries.
 */
const SET_FORMS_LOADING = 'SET_FORMS_LOADING';
const SET_FORMS = 'SET_FORMS';
const SET_FORMS_ERROR = 'SET_FORMS_ERROR';
const APPEND_FORM = 'APPEND_FORM';
const REMOVE_FORM = 'REMOVE_FORM';
const SET_EDITING_LOADING = 'SET_EDITING_LOADING';
const SET_EDITING_FORM = 'SET_EDITING_FORM';
const SET_EDITING_ERROR = 'SET_EDITING_ERROR';
const SET_EDITING_SAVING = 'SET_EDITING_SAVING';
const CLEAR_EDITING = 'CLEAR_EDITING';

interface SetFormsLoadingAction {
	type: typeof SET_FORMS_LOADING;
	loading: boolean;
}
interface SetFormsAction {
	type: typeof SET_FORMS;
	forms: FormSummary[];
}
interface SetFormsErrorAction {
	type: typeof SET_FORMS_ERROR;
	error: string | null;
}
interface AppendFormAction {
	type: typeof APPEND_FORM;
	form: FormSummary;
}
interface RemoveFormAction {
	type: typeof REMOVE_FORM;
	id: number;
}
interface SetEditingLoadingAction {
	type: typeof SET_EDITING_LOADING;
	loading: boolean;
}
interface SetEditingFormAction {
	type: typeof SET_EDITING_FORM;
	form: FormDetail;
}
interface SetEditingErrorAction {
	type: typeof SET_EDITING_ERROR;
	error: string | null;
}
interface SetEditingSavingAction {
	type: typeof SET_EDITING_SAVING;
	saving: boolean;
}
interface ClearEditingAction {
	type: typeof CLEAR_EDITING;
}

const SET_FIELDS_LOADING = 'SET_FIELDS_LOADING';
const SET_FIELDS = 'SET_FIELDS';
const SET_FIELDS_ERROR = 'SET_FIELDS_ERROR';
const ADD_FIELD_LOCAL = 'ADD_FIELD_LOCAL';
const UPDATE_FIELD_LOCAL = 'UPDATE_FIELD_LOCAL';
const DELETE_FIELD_LOCAL = 'DELETE_FIELD_LOCAL';
const DUPLICATE_FIELD_LOCAL = 'DUPLICATE_FIELD_LOCAL';
const REORDER_FIELDS = 'REORDER_FIELDS';
const REPOINT_FIELD_KEY = 'REPOINT_FIELD_KEY';
const CLEAR_FIELDS = 'CLEAR_FIELDS';

interface SetFieldsLoadingAction {
	type: typeof SET_FIELDS_LOADING;
	loading: boolean;
}
interface SetFieldsAction {
	type: typeof SET_FIELDS;
	server: FieldDetail[];
}
interface SetFieldsErrorAction {
	type: typeof SET_FIELDS_ERROR;
	error: string | null;
}
interface AddFieldLocalAction {
	type: typeof ADD_FIELD_LOCAL;
	field: FieldDraft;
}
interface UpdateFieldLocalAction {
	type: typeof UPDATE_FIELD_LOCAL;
	localId: string;
	patch: Partial<FieldDraft>;
}
interface DeleteFieldLocalAction {
	type: typeof DELETE_FIELD_LOCAL;
	localId: string;
}
interface RepointFieldKeyAction {
	type: typeof REPOINT_FIELD_KEY;
	fromKey: string;
	toKey: string;
}
interface DuplicateFieldLocalAction {
	type: typeof DUPLICATE_FIELD_LOCAL;
	/** localId of the field being cloned; the clone goes right after it. */
	afterLocalId: string;
	/** The pre-built clone draft (new localId + key, serverId null). */
	clone: FieldDraft;
}
interface ReorderFieldsAction {
	type: typeof REORDER_FIELDS;
	order: string[];
}
interface ClearFieldsAction {
	type: typeof CLEAR_FIELDS;
}

const SET_STEPS_LOADING = 'SET_STEPS_LOADING';
const SET_STEPS = 'SET_STEPS';
const SET_STEPS_ERROR = 'SET_STEPS_ERROR';
const ADD_STEP_LOCAL = 'ADD_STEP_LOCAL';
const UPDATE_STEP_LOCAL = 'UPDATE_STEP_LOCAL';
const DELETE_STEP_LOCAL = 'DELETE_STEP_LOCAL';
const REORDER_STEPS = 'REORDER_STEPS';
const CLEAR_STEPS = 'CLEAR_STEPS';

const SET_ROUTING = 'SET_ROUTING';
const SET_ROUTING_LOCAL = 'SET_ROUTING_LOCAL';
const ADD_EDGE_LOCAL = 'ADD_EDGE_LOCAL';
const UPDATE_EDGE_LOCAL = 'UPDATE_EDGE_LOCAL';
const DELETE_EDGE_LOCAL = 'DELETE_EDGE_LOCAL';
const SET_ENTRY_LOCAL = 'SET_ENTRY_LOCAL';
const CLEAR_ROUTING = 'CLEAR_ROUTING';

// Attributes Router data and the GET /attributes feed.
const SET_ATTR_ROUTER = 'SET_ATTR_ROUTER';
const SET_ATTR_ROUTER_LOCAL = 'SET_ATTR_ROUTER_LOCAL';
const SET_ATTR_ROUTER_ENTRY = 'SET_ATTR_ROUTER_ENTRY';
const SET_ATTR_ROUTER_RESET = 'SET_ATTR_ROUTER_RESET';
const ADD_ATTR_GROUP = 'ADD_ATTR_GROUP';
const REMOVE_ATTR_GROUP = 'REMOVE_ATTR_GROUP';
const UPDATE_ATTR_GROUP = 'UPDATE_ATTR_GROUP';
const CLEAR_ATTR_ROUTER = 'CLEAR_ATTR_ROUTER';
const SET_ATTRIBUTES = 'SET_ATTRIBUTES';
const SET_ATTRIBUTES_LOADING = 'SET_ATTRIBUTES_LOADING';
const SET_ATTRIBUTES_ERROR = 'SET_ATTRIBUTES_ERROR';

interface SetStepsLoadingAction {
	type: typeof SET_STEPS_LOADING;
	loading: boolean;
}
interface SetStepsAction {
	type: typeof SET_STEPS;
	server: StepDetail[];
}
interface SetStepsErrorAction {
	type: typeof SET_STEPS_ERROR;
	error: string | null;
}
interface AddStepLocalAction {
	type: typeof ADD_STEP_LOCAL;
	step: StepDraft;
}
interface UpdateStepLocalAction {
	type: typeof UPDATE_STEP_LOCAL;
	localId: string;
	patch: Partial<StepDraft>;
}
interface DeleteStepLocalAction {
	type: typeof DELETE_STEP_LOCAL;
	localId: string;
}
interface ReorderStepsAction {
	type: typeof REORDER_STEPS;
	order: string[];
}
interface ClearStepsAction {
	type: typeof CLEAR_STEPS;
}

interface SetRoutingAction {
	type: typeof SET_ROUTING;
	graph: RoutingGraph | null;
}
interface SetRoutingLocalAction {
	type: typeof SET_ROUTING_LOCAL;
	graph: RoutingGraph | null;
}
interface AddEdgeLocalAction {
	type: typeof ADD_EDGE_LOCAL;
	edge: RoutingEdge;
}
interface UpdateEdgeLocalAction {
	type: typeof UPDATE_EDGE_LOCAL;
	id: string;
	patch: Partial<RoutingEdge>;
}
interface DeleteEdgeLocalAction {
	type: typeof DELETE_EDGE_LOCAL;
	id: string;
}
interface SetEntryLocalAction {
	type: typeof SET_ENTRY_LOCAL;
	entry: string | null;
}
interface ClearRoutingAction {
	type: typeof CLEAR_ROUTING;
}

interface SetAttrRouterAction {
	type: typeof SET_ATTR_ROUTER;
	sidecar: AttributesRouterSidecar | null;
}
interface SetAttrRouterLocalAction {
	type: typeof SET_ATTR_ROUTER_LOCAL;
	sidecar: AttributesRouterSidecar | null;
}
interface SetAttrRouterEntryAction {
	type: typeof SET_ATTR_ROUTER_ENTRY;
	entry: string | null;
}
interface SetAttrRouterResetAction {
	type: typeof SET_ATTR_ROUTER_RESET;
	reset: boolean;
}
interface AddAttrGroupAction {
	type: typeof ADD_ATTR_GROUP;
	group: AttributesRouterGroup;
}
interface RemoveAttrGroupAction {
	type: typeof REMOVE_ATTR_GROUP;
	id: string;
}
interface UpdateAttrGroupAction {
	type: typeof UPDATE_ATTR_GROUP;
	id: string;
	patch: Partial<AttributesRouterGroup>;
}
interface ClearAttrRouterAction {
	type: typeof CLEAR_ATTR_ROUTER;
}
interface SetAttributesAction {
	type: typeof SET_ATTRIBUTES;
	rows: AttributeOption[];
}
interface SetAttributesLoadingAction {
	type: typeof SET_ATTRIBUTES_LOADING;
	loading: boolean;
}
interface SetAttributesErrorAction {
	type: typeof SET_ATTRIBUTES_ERROR;
	error: string | null;
}

type AnyAction =
	| SetFormsLoadingAction
	| SetFormsAction
	| SetFormsErrorAction
	| AppendFormAction
	| RemoveFormAction
	| SetEditingLoadingAction
	| SetEditingFormAction
	| SetEditingErrorAction
	| SetEditingSavingAction
	| ClearEditingAction
	| SetFieldsLoadingAction
	| SetFieldsAction
	| SetFieldsErrorAction
	| AddFieldLocalAction
	| UpdateFieldLocalAction
	| DeleteFieldLocalAction
	| RepointFieldKeyAction
	| DuplicateFieldLocalAction
	| ReorderFieldsAction
	| ClearFieldsAction
	| SetStepsLoadingAction
	| SetStepsAction
	| SetStepsErrorAction
	| AddStepLocalAction
	| UpdateStepLocalAction
	| DeleteStepLocalAction
	| ReorderStepsAction
	| ClearStepsAction
	| SetRoutingAction
	| SetRoutingLocalAction
	| AddEdgeLocalAction
	| UpdateEdgeLocalAction
	| DeleteEdgeLocalAction
	| SetEntryLocalAction
	| ClearRoutingAction
	| SetAttrRouterAction
	| SetAttrRouterLocalAction
	| SetAttrRouterEntryAction
	| SetAttrRouterResetAction
	| AddAttrGroupAction
	| RemoveAttrGroupAction
	| UpdateAttrGroupAction
	| ClearAttrRouterAction
	| SetAttributesAction
	| SetAttributesLoadingAction
	| SetAttributesErrorAction;

/**
 * Shape of the store state. Kept flat, one slot per resource.
 */
export interface BuilderState {
	boot: BlakolCfwAdminBoot;
	forms: {
		items: FormSummary[];
		loading: boolean;
		error: string | null;
		// Null when never fetched, else the time of the last successful
		// fetch. Lets the resolver skip a refetch on remount.
		fetchedAt: number | null;
	};
	// The FORM open on the edit page. `form` is the server's last-known
	// state; the edit page compares its own working copy against it.
	editing: {
		form: FormDetail | null;
		loading: boolean;
		saving: boolean;
		error: string | null;
	};
	// The edited FORM's fields. `server` is the last saved snapshot and
	// `drafts` the working copy; they differ when there are unsaved changes,
	// including order, new and deleted fields. `loaded` tells "never
	// fetched" from "no fields", so router detection never runs on a list
	// that has not been fetched yet.
	editingFields: {
		drafts: FieldDraft[];
		server: FieldDetail[];
		loaded: boolean;
		loading: boolean;
		error: string | null;
	};
	// The edited FORM's steps, staged like `editingFields`. `loaded` tells
	// "never fetched" from "every step deleted", so Save never treats an
	// unfetched list as a delete-all.
	editingSteps: {
		drafts: StepDraft[];
		server: StepDetail[];
		loaded: boolean;
		loading: boolean;
		error: string | null;
	};
	// The edited FORM's flow graph. `working` is the copy the canvas edits;
	// `server` is the saved graph from `form.settings.routing`. A null graph
	// means steps run in order. `loaded` keeps an unseeded slice from
	// looking dirty.
	routing: {
		working: RoutingGraph | null;
		server: RoutingGraph | null;
		loaded: boolean;
	};
	// The Attributes Router data (`settings.attributes_router`), staged like
	// `routing`. Null when the FORM has no Attributes Router.
	attributesRouter: {
		working: AttributesRouterSidecar | null;
		server: AttributesRouterSidecar | null;
		loaded: boolean;
	};
	// The shop's global product attributes (GET /attributes) for the group
	// editor's condition dropdowns. Fetched once per edit page.
	attributes: {
		rows: AttributeOption[];
		loaded: boolean;
		loading: boolean;
		error: string | null;
	};
}

const DEFAULT_BOOT: BlakolCfwAdminBoot = {
	restUrl: '',
	restNonce: '',
	fieldTypes: [],
	previewContext: {},
	pluginVersion: '0.0.0',
	settingsDefaults: {},
};

function initialState(): BuilderState {
	return {
		boot: window.blakolCfwAdmin ?? DEFAULT_BOOT,
		forms: {
			items: [],
			loading: false,
			error: null,
			fetchedAt: null,
		},
		editing: {
			form: null,
			loading: false,
			saving: false,
			error: null,
		},
		editingFields: {
			drafts: [],
			server: [],
			loaded: false,
			loading: false,
			error: null,
		},
		editingSteps: {
			drafts: [],
			server: [],
			loaded: false,
			loading: false,
			error: null,
		},
		routing: {
			working: null,
			server: null,
			loaded: false,
		},
		attributesRouter: {
			working: null,
			server: null,
			loaded: false,
		},
		attributes: {
			rows: [],
			loaded: false,
			loading: false,
			error: null,
		},
	};
}

/**
 * Stable client-side id for a draft field, used as the list and diff key
 * before the field is saved. Crypto-random when available.
 */
function localFieldId(): string {
	const c = (window as unknown as { crypto?: Crypto }).crypto;
	if (c && typeof c.randomUUID === 'function') {
		return `local-${c.randomUUID()}`;
	}
	return `local-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/**
 * Stable client-side id for a draft step, in the same scheme as
 * {@link localFieldId}.
 */
function localStepId(): string {
	const c = (window as unknown as { crypto?: Crypto }).crypto;
	if (c && typeof c.randomUUID === 'function') {
		return `local-${c.randomUUID()}`;
	}
	return `local-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/**
 * A stable `key` for a new draft step, in the server's `step_<slug>`
 * scheme (`RestController::create_step`). The key survives the save
 * unchanged, so the canvas can draw edges, which reference step keys,
 * before the first Save. The server still runs `sanitize_key` and catches
 * collisions.
 */
function draftStepKey(): string {
	return `step_${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Stable client-side id for a routing edge, prefixed `edge_` to tell it
 * apart from step and field ids.
 */
function localEdgeId(): string {
	const c = (window as unknown as { crypto?: Crypto }).crypto;
	if (c && typeof c.randomUUID === 'function') {
		return `edge_${c.randomUUID()}`;
	}
	return `edge_${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/** A new empty routing graph, the working copy's starting point. */
function emptyRouting(): RoutingGraph {
	return { version: 1, entry: null, edges: [] };
}

/**
 * Deep-clone a routing graph (or pass through null).
 *
 * @param graph Graph to clone, or null.
 */
function cloneRouting(graph: RoutingGraph | null): RoutingGraph | null {
	return graph === null
		? null
		: (JSON.parse(JSON.stringify(graph)) as RoutingGraph);
}

/**
 * Rewrite every condition tree in the FORM with `walk`, and merge the
 * results back into the state.
 *
 * A field key can be used by a field's show/hide rule, a step's skip rule,
 * a flow arrow and an Attributes Router group. When a field is deleted or
 * renamed, all four must be updated, or the server rejects the next save.
 *
 * When a rule becomes empty, its owner is removed too, except a field,
 * which just loses its rule and is always shown. An empty skip rule would
 * skip the step every time, and an empty arrow or router group would
 * become its node's catch-all.
 *
 * Only the working copies change, so the cleanup shows as unsaved changes.
 *
 * @param state The store state.
 * @param walk  Rewrite for one tree; returns the new tree, or null.
 * @return The state with every tree rewritten.
 */
function mapConditionTrees(
	state: BuilderState,
	walk: (node: FieldConditionNode | null) => FieldConditionNode | null
): BuilderState {
	const drafts = state.editingFields.drafts.map((d) => {
		const next = walk(d.conditions);
		return next === d.conditions ? d : { ...d, conditions: next };
	});

	const steps = state.editingSteps.drafts.map((st) => {
		if (!st.branching) {
			return st;
		}
		const had = st.branching.condition;
		const next = walk(had);
		if (next === had) {
			return st;
		}
		// No condition left: drop the rule rather than skip the step always.
		if (null === next) {
			return { ...st, branching: null };
		}
		return { ...st, branching: { ...st.branching, condition: next } };
	});

	const graph = state.routing.working;
	let routingWorking = graph;
	if (graph) {
		const edges: RoutingEdge[] = [];
		let touched = false;
		graph.edges.forEach((e) => {
			const next = walk(e.condition);
			if (next === e.condition) {
				edges.push(e);
				return;
			}
			touched = true;
			// An arrow without its condition would become this node's
			// default and take over the branches after it, so remove it.
			if (null !== next) {
				edges.push({ ...e, condition: next });
			}
		});
		if (touched) {
			routingWorking = { ...graph, edges };
		}
	}

	const router = state.attributesRouter.working;
	let routerWorking = router;
	if (router) {
		const groups: AttributesRouterGroup[] = [];
		let touched = false;
		router.groups.forEach((g) => {
			const next = walk(g.conditions);
			if (next === g.conditions) {
				groups.push(g);
				return;
			}
			touched = true;
			// As with arrows: a group with no rule would become the
			// router's catch-all lane.
			if (null !== next) {
				groups.push({ ...g, conditions: next });
			}
		});
		if (touched) {
			routerWorking = { ...router, groups };
		}
	}

	return {
		...state,
		editingFields: { ...state.editingFields, drafts },
		editingSteps: { ...state.editingSteps, drafts: steps },
		routing:
			routingWorking === state.routing.working
				? state.routing
				: { ...state.routing, working: routingWorking },
		attributesRouter:
			routerWorking === state.attributesRouter.working
				? state.attributesRouter
				: { ...state.attributesRouter, working: routerWorking },
	};
}

/** A new empty Attributes Router sidecar. */
function emptyAttrRouter(): AttributesRouterSidecar {
	return { entry: null, reset_on_variation_change: false, groups: [] };
}

/**
 * Deep-clone an Attributes Router sidecar (or pass through null).
 *
 * @param sidecar Sidecar to clone, or null.
 */
function cloneAttrRouter(
	sidecar: AttributesRouterSidecar | null
): AttributesRouterSidecar | null {
	return sidecar === null
		? null
		: (JSON.parse(JSON.stringify(sidecar)) as AttributesRouterSidecar);
}

/**
 * Stable client-side id for an Attributes Router group, prefixed `grp_`.
 * Not index-based, because the server keys edges off it and groups can be
 * removed; uses only characters `sanitize_key` keeps.
 */
function localGroupId(): string {
	const c = (window as unknown as { crypto?: Crypto }).crypto;
	if (c && typeof c.randomUUID === 'function') {
		return `grp_${c.randomUUID().replace(/-/g, '').slice(0, 12)}`;
	}
	return `grp_${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Turn a server FieldDetail into a working FieldDraft. The numeric
 * `stepId` becomes `srv-<id>`, the localId {@link stepDraftFromServer}
 * gives the step, so no lookup across slices is needed.
 *
 * @param f Server field record.
 */
function draftFromServer(f: FieldDetail): FieldDraft {
	return {
		localId: `srv-${f.id}`,
		serverId: f.id,
		key: f.key,
		type: f.type,
		label: f.label ?? '',
		placeholder: f.placeholder ?? '',
		helpText: f.helpText ?? '',
		required: f.required,
		config: f.config ?? {},
		pricing: normalizePricing(f.pricing),
		conditions: normalizeConditions(f.conditions),
		stepId: f.stepId === null ? null : `srv-${f.stepId}`,
		parentFieldId:
			f.parentFieldId === null ? null : `srv-${f.parentFieldId}`,
		deleted: false,
	};
}

/**
 * Whether a draft field's three JSON blobs still match its server record.
 *
 * The blobs are compared by `JSON.stringify`, so both sides go through the
 * same normalisers first. PHP sends an empty associative array as `[]`
 * where the draft holds `{}`, and the normalisers also make key order
 * match; they are idempotent, so normalising the draft again is safe. See
 * `settingsBlob.ts` for the same rule on FORM settings.
 *
 * Used by `areFieldsDirty` for the "Unsaved changes" badge.
 *
 * @param srv   The server field record.
 * @param draft The working draft.
 * @return True when config, pricing and conditions all still match.
 */
export function fieldBlobsMatch(srv: FieldDetail, draft: FieldDraft): boolean {
	const pricing = (v: unknown): string =>
		JSON.stringify(
			normalizePricing((v ?? null) as Record<string, unknown> | null)
		);
	const conditions = (v: unknown): string =>
		JSON.stringify(
			normalizeConditions((v ?? null) as Record<string, unknown> | null)
		);
	return (
		JSON.stringify(asSettingsObject(srv.config)) ===
			JSON.stringify(asSettingsObject(draft.config)) &&
		pricing(srv.pricing) === pricing(draft.pricing) &&
		conditions(srv.conditions) === conditions(draft.conditions)
	);
}

/**
 * Turn a server StepDetail into a working StepDraft. The localId is
 * `srv-<id>`, so `FieldDraft.stepId` keeps matching across a refetch.
 *
 * @param s Server step record.
 */
function stepDraftFromServer(s: StepDetail): StepDraft {
	return {
		localId: `srv-${s.id}`,
		serverId: s.id,
		key: s.key,
		title: s.title ?? '',
		description: s.description ?? '',
		navLabel: s.navLabel ?? '',
		branching: normalizeStepBranching(s.branchingRules),
		deleted: false,
	};
}

/**
 * Condition operators the builder accepts from the server. A rule with any
 * other operator is dropped on load.
 */
const COND_OPS: FieldCondition['operator'][] = [
	'equals',
	'not_equals',
	'contains',
	'is_empty',
	'is_not_empty',
	'greater_than',
	'less_than',
	'in_list',
	'not_in_list',
	'matches_regex',
];

/**
 * Normalise one server condition node into a clean rule or group. Groups
 * recurse and drop children that do not parse; a node that does not parse
 * becomes null. The server validates again on save.
 *
 * @param raw   The server condition node.
 * @param depth Recursion guard (same cap as the engine).
 */
function normalizeConditionNode(
	raw: unknown,
	depth: number
): FieldConditionNode | null {
	if (!raw || typeof raw !== 'object' || depth > 8) {
		return null;
	}
	const obj = raw as Record<string, unknown>;

	if ('logic' in obj && Array.isArray(obj.rules)) {
		const rules: FieldConditionNode[] = [];
		(obj.rules as unknown[]).forEach((child) => {
			const node = normalizeConditionNode(child, depth + 1);
			if (node) {
				rules.push(node);
			}
		});
		return {
			logic: String(obj.logic).toLowerCase() === 'or' ? 'or' : 'and',
			rules,
		} as FieldConditionGroup;
	}

	const field = obj.field;
	const operator = obj.operator;
	if (typeof field !== 'string' || typeof operator !== 'string') {
		return null;
	}
	if (!(COND_OPS as string[]).includes(operator)) {
		return null;
	}
	const rawValue = obj.value;
	return {
		field,
		operator: operator as FieldCondition['operator'],
		value:
			typeof rawValue === 'string' || typeof rawValue === 'number'
				? String(rawValue)
				: '',
	};
}

/**
 * Coerce a server `conditions` blob into the editable tree (single
 * rule or AND/OR group), or null for "always show".
 *
 * @param raw The server `conditions` value.
 */
function normalizeConditions(
	raw: Record<string, unknown> | null
): FieldConditionNode | null {
	return normalizeConditionNode(raw, 0);
}

/**
 * Coerce a server step `branching_rules` blob into the editable
 * `StepBranching` shape, or null when there is no usable rule. The
 * `condition` uses the field-condition normaliser. Matches the read side of
 * `RestController::sanitize_branching()`.
 *
 * @param raw The server `branchingRules` value.
 */
function normalizeStepBranching(
	raw: Record<string, unknown> | null
): StepBranching | null {
	if (!raw || typeof raw !== 'object') {
		return null;
	}
	const action = (raw as { action?: unknown }).action;
	if (typeof action !== 'string' || action === '') {
		return null;
	}
	const rawCond = (raw as { condition?: unknown }).condition;
	return {
		condition:
			rawCond && typeof rawCond === 'object'
				? normalizeConditionNode(rawCond, 0)
				: null,
		action,
	};
}

/**
 * Coerce a server pricing blob into the `FieldPricing` shape, or null
 * when there is no pricing. Follows the shape
 * `RestController::sanitize_pricing()` returns; the checks happen there,
 * so this works on shape only, like `normalizeConditions`. The stored mode
 * and every key besides `amount` and `options` pass through as stored.
 *
 * @param raw The server `pricing` value.
 */
function normalizePricing(
	raw: Record<string, unknown> | null
): FieldPricing | null {
	if (!raw || typeof raw !== 'object') {
		return null;
	}
	// The legacy `quantity` mode charges the same as `flat`. The server's
	// `PricingShape` renames it; this keeps a stray one as `flat` too.
	const flatIfLegacy = (m: unknown, fallback: string): string => {
		const s = typeof m === 'string' && '' !== m ? m : fallback;
		return 'quantity' === s ? 'flat' : s;
	};

	const rawOpts = (raw as { options?: unknown }).options;
	const options: Record<string, number | PerOptionPricingEntry> = {};
	if (rawOpts && typeof rawOpts === 'object') {
		const optsObj = rawOpts as Record<string, unknown>;
		Object.keys(optsObj).forEach((k) => {
			const v = optsObj[k];
			// An option may store a `{ mode, amount }` entry; a plain number
			// is a flat amount. Keep the object form, since `Number()` on it
			// would zero the price.
			if (v && typeof v === 'object') {
				const entry = v as { mode?: unknown; amount?: unknown };
				options[k] = {
					mode: flatIfLegacy(
						entry.mode,
						'flat'
					) as PerOptionPricingEntry['mode'],
					amount: Number(entry.amount) || 0,
				};
			} else {
				options[k] = Number(v) || 0;
			}
		});
	}

	// A fixed key order: dirty checks compare the JSON.
	const out: FieldPricing = {
		mode: flatIfLegacy(raw.mode, 'none') as FieldPricing['mode'],
		amount: Number((raw as { amount?: unknown }).amount) || 0,
		options,
	};
	const rest = out as unknown as Record<string, unknown>;
	Object.keys(raw)
		.filter((k) => !['mode', 'amount', 'options'].includes(k))
		.sort()
		.forEach((k) => {
			rest[k] = raw[k];
		});
	return out;
}

/**
 * Shape of the error `apiFetch` rejects with when a REST route returns a
 * `WP_Error`. Lets the UI read the server's `code` along with the message.
 */
export interface RestApiError {
	code: string;
	message: string;
	status?: number;
	/** The `WP_Error` data, such as `{ status, holder }` on a locked save. */
	data?: { status?: number; holder?: FormLockHolder };
}

/**
 * Body shape for `POST /forms`. When `slug` or `displayMode` is omitted,
 * the server derives the slug from the name and uses `embedded`.
 */
export interface CreateFormPayload {
	name: string;
	slug?: string;
	displayMode?: FormSummary['displayMode'];
}

/**
 * Result of the `createForm` thunk: the created FORM, or an error message
 * for the create modal.
 */
export type CreateFormResult =
	| { kind: 'created'; form: FormSummary }
	| { kind: 'error'; message: string };

/**
 * Editable subset the edit page sends on `PUT /forms/:id`. Every field is
 * optional; the endpoint accepts partial updates.
 */
export interface UpdateFormPayload {
	name?: string;
	slug?: string;
	status?: FormSummary['status'];
	displayMode?: FormSummary['displayMode'];
	settings?: Record<string, unknown>;
}

/**
 * Result of the `updateForm` thunk. `'saved'` carries the detail as the
 * server saved it (the slug may have gained a suffix, the version a bump);
 * `'error'` carries a message to show.
 */
export type UpdateFormResult =
	| { kind: 'saved'; form: FormDetail }
	| { kind: 'error'; message: string };

/**
 * Result of the `saveGraph` thunk. On success it carries what the server
 * saved, and the store has already been reset from it. On failure `code`
 * and `holder` tell when another builder window holds the FORM's edit lock
 * (`blakol_cfw_form_locked`).
 */
export type SaveGraphResult =
	| { ok: true; graph: FormGraph }
	| {
			ok: false;
			message: string;
			code: string;
			holder: FormLockHolder | null;
	  };

// The store's types are inferred from the options object; consumers cast
// `useDispatch(STORE_NAME)` to the dispatch shape they need.
const store = createReduxStore(STORE_NAME, {
	reducer(
		state: BuilderState = initialState(),
		action: AnyAction
	): BuilderState {
		switch (action.type) {
			case SET_FORMS_LOADING:
				return {
					...state,
					forms: { ...state.forms, loading: action.loading },
				};
			case SET_FORMS:
				return {
					...state,
					forms: {
						items: action.forms,
						loading: false,
						error: null,
						fetchedAt: Date.now(),
					},
				};
			case SET_FORMS_ERROR:
				return {
					...state,
					forms: {
						...state.forms,
						loading: false,
						error: action.error,
					},
				};
			case APPEND_FORM:
				return {
					...state,
					forms: {
						...state.forms,
						items: [action.form, ...state.forms.items],
						// Set fetchedAt so the list stops showing its
						// first-load spinner if a FORM was created before
						// the list loaded.
						fetchedAt: state.forms.fetchedAt ?? Date.now(),
					},
				};
			case REMOVE_FORM:
				return {
					...state,
					forms: {
						...state.forms,
						// Drop the deleted row locally, the reverse of
						// APPEND_FORM.
						items: state.forms.items.filter(
							(f) => f.id !== action.id
						),
					},
				};
			case SET_EDITING_LOADING:
				return {
					...state,
					editing: {
						...state.editing,
						loading: action.loading,
						// Starting a load clears any stale error.
						error: action.loading ? null : state.editing.error,
					},
				};
			case SET_EDITING_FORM:
				return {
					...state,
					editing: {
						form: action.form,
						loading: false,
						saving: false,
						error: null,
					},
					// Keep the list slot's summary in sync so navigating
					// back shows the saved name/status without a refetch.
					forms: {
						...state.forms,
						items: state.forms.items.map((f) =>
							f.id === action.form.id
								? {
										id: action.form.id,
										uuid: action.form.uuid,
										name: action.form.name,
										slug: action.form.slug,
										status: action.form.status,
										displayMode: action.form.displayMode,
										fieldsCount: action.form.fieldsCount,
										version: action.form.version,
										updatedAt: action.form.updatedAt,
									}
								: f
						),
					},
				};
			case SET_EDITING_ERROR:
				return {
					...state,
					editing: {
						...state.editing,
						loading: false,
						saving: false,
						error: action.error,
					},
				};
			case SET_EDITING_SAVING:
				return {
					...state,
					editing: { ...state.editing, saving: action.saving },
				};
			case CLEAR_EDITING:
				return {
					...state,
					editing: {
						form: null,
						loading: false,
						saving: false,
						error: null,
					},
				};
			case SET_FIELDS_LOADING:
				return {
					...state,
					editingFields: {
						...state.editingFields,
						loading: action.loading,
						error: action.loading
							? null
							: state.editingFields.error,
					},
				};
			case SET_FIELDS:
				return {
					...state,
					editingFields: {
						server: action.server,
						drafts: action.server.map(draftFromServer),
						loaded: true,
						loading: false,
						error: null,
					},
				};
			case SET_FIELDS_ERROR:
				return {
					...state,
					editingFields: {
						...state.editingFields,
						loading: false,
						error: action.error,
					},
				};
			case ADD_FIELD_LOCAL:
				return {
					...state,
					editingFields: {
						...state.editingFields,
						drafts: [...state.editingFields.drafts, action.field],
					},
				};
			case UPDATE_FIELD_LOCAL: {
				// When a section moves to another step, its grouped fields
				// move with it, so a child's step always matches its box.
				const edited = state.editingFields.drafts.find(
					(d) => d.localId === action.localId
				);
				const cascadeStep =
					!!edited &&
					edited.type === 'section' &&
					Object.prototype.hasOwnProperty.call(
						action.patch,
						'stepId'
					);
				const nextStepId = action.patch.stepId ?? null;
				return {
					...state,
					editingFields: {
						...state.editingFields,
						drafts: state.editingFields.drafts.map((d) => {
							if (d.localId === action.localId) {
								return { ...d, ...action.patch };
							}
							if (
								cascadeStep &&
								d.parentFieldId === action.localId
							) {
								return { ...d, stepId: nextStepId };
							}
							return d;
						}),
					},
				};
			}
			case DELETE_FIELD_LOCAL: {
				// Deleting a section keeps its grouped fields as top-level
				// fields, as the server does.
				const removed = state.editingFields.drafts.find(
					(d) => d.localId === action.localId
				);
				const removedSection = !!removed && removed.type === 'section';
				// Remove the rules that read the deleted key, or the server
				// rejects the save. Skipped when another field still has the
				// same key, since the rules still resolve.
				const goneKey = removed ? removed.key : '';
				const keyStillUsed =
					'' !== goneKey &&
					state.editingFields.drafts.some(
						(d) =>
							d.localId !== action.localId &&
							!d.deleted &&
							d.key === goneKey
					);
				const base =
					'' === goneKey || keyStillUsed
						? state
						: mapConditionTrees(state, (node) =>
								pruneFieldFromCondition(node, goneKey)
							);
				return {
					...base,
					editingFields: {
						...base.editingFields,
						drafts: base.editingFields.drafts
							// Drop an unsaved field; mark a saved one deleted
							// for the next Save.
							.map((d) => {
								if (d.localId === action.localId) {
									return { ...d, deleted: true };
								}
								if (
									removedSection &&
									d.parentFieldId === action.localId
								) {
									return { ...d, parentFieldId: null };
								}
								return d;
							})
							.filter(
								(d) =>
									!(
										d.localId === action.localId &&
										d.serverId === null
									)
							),
					},
				};
			}
			case REPOINT_FIELD_KEY: {
				// A renamed field key: rules that read the old key follow it.
				// Dispatched once when the field editor closes on OK, not per
				// keystroke, because a half-typed key can collide with
				// another field's and could not be told apart afterwards.
				return mapConditionTrees(state, (node) =>
					repointFieldInCondition(node, action.fromKey, action.toKey)
				);
			}
			case DUPLICATE_FIELD_LOCAL: {
				// Insert the clone right after its source field.
				const out: FieldDraft[] = [];
				state.editingFields.drafts.forEach((d) => {
					out.push(d);
					if (d.localId === action.afterLocalId) {
						out.push(action.clone);
					}
				});
				return {
					...state,
					editingFields: {
						...state.editingFields,
						drafts: out,
					},
				};
			}
			case REORDER_FIELDS: {
				const byId = new Map(
					state.editingFields.drafts.map((d) => [d.localId, d])
				);
				const reordered = action.order
					.map((id) => byId.get(id))
					.filter((d): d is FieldDraft => Boolean(d));
				// Keep deleted drafts, which are not in the visible order,
				// so Save still deletes them.
				const tombstones = state.editingFields.drafts.filter(
					(d) => d.deleted && !action.order.includes(d.localId)
				);
				return {
					...state,
					editingFields: {
						...state.editingFields,
						drafts: [...reordered, ...tombstones],
					},
				};
			}
			case CLEAR_FIELDS:
				return {
					...state,
					editingFields: {
						drafts: [],
						server: [],
						loaded: false,
						loading: false,
						error: null,
					},
				};
			case SET_STEPS_LOADING:
				return {
					...state,
					editingSteps: {
						...state.editingSteps,
						loading: action.loading,
						error: action.loading ? null : state.editingSteps.error,
					},
				};
			case SET_STEPS:
				return {
					...state,
					editingSteps: {
						server: action.server,
						drafts: action.server.map(stepDraftFromServer),
						loaded: true,
						loading: false,
						error: null,
					},
				};
			case SET_STEPS_ERROR:
				return {
					...state,
					editingSteps: {
						...state.editingSteps,
						loading: false,
						error: action.error,
					},
				};
			case ADD_STEP_LOCAL:
				return {
					...state,
					editingSteps: {
						...state.editingSteps,
						drafts: [...state.editingSteps.drafts, action.step],
					},
				};
			case UPDATE_STEP_LOCAL:
				return {
					...state,
					editingSteps: {
						...state.editingSteps,
						drafts: state.editingSteps.drafts.map((d) =>
							d.localId === action.localId
								? { ...d, ...action.patch }
								: d
						),
					},
				};
			case DELETE_STEP_LOCAL: {
				const deletedKey =
					state.editingSteps.drafts.find(
						(d) => d.localId === action.localId
					)?.key ?? '';
				const editingSteps = {
					...state.editingSteps,
					drafts: state.editingSteps.drafts
						.map((d) =>
							d.localId === action.localId
								? { ...d, deleted: true }
								: d
						)
						.filter(
							(d) =>
								!(
									d.localId === action.localId &&
									d.serverId === null
								)
						),
				};
				// Drop routing edges touching the deleted step, and clear the
				// entry if it pointed there.
				const working = state.routing.working;
				const routing =
					working && deletedKey !== ''
						? {
								...state.routing,
								working: {
									...working,
									entry:
										working.entry === deletedKey
											? null
											: working.entry,
									edges: working.edges.filter(
										(e) =>
											e.from !== deletedKey &&
											e.to !== deletedKey
									),
								},
							}
						: state.routing;
				return { ...state, editingSteps, routing };
			}
			case REORDER_STEPS: {
				const byId = new Map(
					state.editingSteps.drafts.map((d) => [d.localId, d])
				);
				const reordered = action.order
					.map((id) => byId.get(id))
					.filter((d): d is StepDraft => Boolean(d));
				const tombstones = state.editingSteps.drafts.filter(
					(d) => d.deleted && !action.order.includes(d.localId)
				);
				return {
					...state,
					editingSteps: {
						...state.editingSteps,
						drafts: [...reordered, ...tombstones],
					},
				};
			}
			case CLEAR_STEPS:
				return {
					...state,
					editingSteps: {
						drafts: [],
						server: [],
						loaded: false,
						loading: false,
						error: null,
					},
				};
			case SET_ROUTING:
				return {
					...state,
					routing: {
						working: cloneRouting(action.graph),
						server: cloneRouting(action.graph),
						loaded: true,
					},
				};
			case SET_ROUTING_LOCAL:
				return {
					...state,
					routing: {
						...state.routing,
						working: cloneRouting(action.graph),
					},
				};
			case ADD_EDGE_LOCAL: {
				const cur = state.routing.working ?? emptyRouting();
				return {
					...state,
					routing: {
						...state.routing,
						working: { ...cur, edges: [...cur.edges, action.edge] },
					},
				};
			}
			case UPDATE_EDGE_LOCAL: {
				const cur = state.routing.working ?? emptyRouting();
				return {
					...state,
					routing: {
						...state.routing,
						working: {
							...cur,
							edges: cur.edges.map((e) =>
								e.id === action.id
									? { ...e, ...action.patch }
									: e
							),
						},
					},
				};
			}
			case DELETE_EDGE_LOCAL: {
				const cur = state.routing.working ?? emptyRouting();
				return {
					...state,
					routing: {
						...state.routing,
						working: {
							...cur,
							edges: cur.edges.filter((e) => e.id !== action.id),
						},
					},
				};
			}
			case SET_ENTRY_LOCAL: {
				const cur = state.routing.working ?? emptyRouting();
				return {
					...state,
					routing: {
						...state.routing,
						working: { ...cur, entry: action.entry },
					},
				};
			}
			case CLEAR_ROUTING:
				return {
					...state,
					routing: { working: null, server: null, loaded: false },
				};
			case SET_ATTR_ROUTER:
				return {
					...state,
					attributesRouter: {
						working: cloneAttrRouter(action.sidecar),
						server: cloneAttrRouter(action.sidecar),
						loaded: true,
					},
				};
			case SET_ATTR_ROUTER_LOCAL:
				return {
					...state,
					attributesRouter: {
						...state.attributesRouter,
						working: cloneAttrRouter(action.sidecar),
					},
				};
			case SET_ATTR_ROUTER_ENTRY: {
				const cur = state.attributesRouter.working ?? emptyAttrRouter();
				return {
					...state,
					attributesRouter: {
						...state.attributesRouter,
						working: { ...cur, entry: action.entry },
					},
				};
			}
			case SET_ATTR_ROUTER_RESET: {
				const cur = state.attributesRouter.working ?? emptyAttrRouter();
				return {
					...state,
					attributesRouter: {
						...state.attributesRouter,
						working: {
							...cur,
							reset_on_variation_change: action.reset,
						},
					},
				};
			}
			case ADD_ATTR_GROUP: {
				const cur = state.attributesRouter.working ?? emptyAttrRouter();
				return {
					...state,
					attributesRouter: {
						...state.attributesRouter,
						working: {
							...cur,
							groups: [...cur.groups, action.group],
						},
					},
				};
			}
			case REMOVE_ATTR_GROUP: {
				const cur = state.attributesRouter.working ?? emptyAttrRouter();
				return {
					...state,
					attributesRouter: {
						...state.attributesRouter,
						working: {
							...cur,
							groups: cur.groups.filter(
								(g) => g.id !== action.id
							),
						},
					},
				};
			}
			case UPDATE_ATTR_GROUP: {
				const cur = state.attributesRouter.working ?? emptyAttrRouter();
				return {
					...state,
					attributesRouter: {
						...state.attributesRouter,
						working: {
							...cur,
							groups: cur.groups.map((g) =>
								g.id === action.id
									? { ...g, ...action.patch }
									: g
							),
						},
					},
				};
			}
			case CLEAR_ATTR_ROUTER:
				return {
					...state,
					attributesRouter: {
						working: null,
						server: null,
						loaded: false,
					},
				};
			case SET_ATTRIBUTES:
				return {
					...state,
					attributes: {
						rows: action.rows,
						loaded: true,
						loading: false,
						error: null,
					},
				};
			case SET_ATTRIBUTES_LOADING:
				return {
					...state,
					attributes: {
						...state.attributes,
						loading: action.loading,
					},
				};
			case SET_ATTRIBUTES_ERROR:
				return {
					...state,
					attributes: {
						...state.attributes,
						loading: false,
						error: action.error,
					},
				};
			default:
				return state;
		}
	},

	actions: {
		/**
		 * Replace the FORM list with the given array.
		 *
		 * @param forms Summary rows for every FORM.
		 */
		setForms(forms: FormSummary[]): SetFormsAction {
			return { type: SET_FORMS, forms };
		},

		/**
		 * Toggle the loading flag for the FORM list slot.
		 *
		 * @param loading True while a fetch is in flight.
		 */
		setFormsLoading(loading: boolean): SetFormsLoadingAction {
			return { type: SET_FORMS_LOADING, loading };
		},

		/**
		 * Record a fetch error (or clear it by passing `null`).
		 *
		 * @param error User-facing error message, or null.
		 */
		setFormsError(error: string | null): SetFormsErrorAction {
			return { type: SET_FORMS_ERROR, error };
		},

		/**
		 * Insert a newly created FORM at the top of the list, so the create
		 * flow needs no refetch.
		 *
		 * @param form Summary returned by `POST /forms`.
		 */
		appendForm(form: FormSummary): AppendFormAction {
			return { type: APPEND_FORM, form };
		},

		/**
		 * Delete a FORM (DELETE /forms/:id) and drop it from the list. The
		 * server also deletes the FORM's fields, steps, assignments and
		 * translation rows.
		 *
		 * @param id FORM id to delete.
		 * @return Thunk resolving to `{ ok: true } | { ok: false, message }`.
		 */
		deleteForm(id: number) {
			return async ({
				dispatch,
			}: {
				dispatch: (action: unknown) => unknown;
			}): Promise<{ ok: true } | { ok: false; message: string }> => {
				try {
					await apiFetch({
						path: `/blakol-cfw/v1/forms/${id}`,
						method: 'DELETE',
					});
					dispatch({ type: REMOVE_FORM, id });
					return { ok: true };
				} catch (e) {
					const apiError = e as Partial<RestApiError>;
					return {
						ok: false,
						message:
							apiError.message ?? 'Failed to delete the FORM.',
					};
				}
			};
		},

		/**
		 * Fetch the FORM list and dispatch the loading, success and error
		 * actions.
		 *
		 * The async actions in this store are async-function thunks rather
		 * than generators: a generator's `yield apiFetch(...)` is not
		 * reliably awaited and can put the Promise itself into state.
		 *
		 * @return Thunk that dispatches the loading / forms / error actions.
		 */
		fetchForms() {
			return async ({
				dispatch,
			}: {
				dispatch: (action: unknown) => unknown;
			}): Promise<void> => {
				dispatch({ type: SET_FORMS_LOADING, loading: true });
				// Send the builder windows this tab has left: their locks may
				// not be released yet and must not show as another window's.
				const left = leftLockWindows();
				try {
					const forms = (await apiFetch({
						path:
							'/blakol-cfw/v1/forms' +
							(left.length > 0
								? `?left=${encodeURIComponent(left.join(','))}`
								: ''),
					})) as FormSummary[];
					dispatch({ type: SET_FORMS, forms });
				} catch (e) {
					const message =
						e instanceof Error
							? e.message
							: 'Failed to load forms.';
					dispatch({ type: SET_FORMS_ERROR, error: message });
				}
			};
		},

		/**
		 * Create a new FORM via `POST /forms`. The result tells the call
		 * site what to do:
		 *
		 *   - `{ kind: 'created', form }`: close the modal, open the editor
		 *   - `{ kind: 'error', message }`: show the error in the modal
		 *
		 * @param payload Body for the POST request.
		 * @return Thunk that resolves to a CreateFormResult.
		 */
		createForm(payload: CreateFormPayload) {
			return async ({
				dispatch,
			}: {
				dispatch: (action: unknown) => unknown;
			}): Promise<CreateFormResult> => {
				try {
					const created = (await apiFetch({
						path: '/blakol-cfw/v1/forms',
						method: 'POST',
						data: {
							name: payload.name,
							slug: payload.slug ?? '',
							display_mode: payload.displayMode ?? 'embedded',
						},
					})) as FormSummary;

					dispatch({ type: APPEND_FORM, form: created });

					return { kind: 'created', form: created };
				} catch (e) {
					const apiError = e as Partial<RestApiError>;
					const message =
						apiError.message ?? 'Failed to create FORM.';

					return { kind: 'error', message };
				}
			};
		},

		/**
		 * Clear the editing slot when the edit page unmounts, so the next
		 * open does not briefly show the previous FORM.
		 */
		clearEditing(): ClearEditingAction {
			return { type: CLEAR_EDITING };
		},

		/**
		 * Load one FORM into the editing slot via `GET /forms/:id`.
		 *
		 * @param id FORM id to load.
		 * @return Thunk that dispatches loading / form / error.
		 */
		fetchForm(id: number) {
			return async ({
				dispatch,
			}: {
				dispatch: (action: unknown) => unknown;
			}): Promise<void> => {
				dispatch({ type: SET_EDITING_LOADING, loading: true });
				try {
					const form = (await apiFetch({
						path: `/blakol-cfw/v1/forms/${id}`,
					})) as FormDetail;
					dispatch({ type: SET_EDITING_FORM, form });
				} catch (e) {
					const apiError = e as Partial<RestApiError>;
					dispatch({
						type: SET_EDITING_ERROR,
						error: apiError.message ?? 'Failed to load the FORM.',
					});
				}
			};
		},

		/**
		 * Save edits via `PUT /forms/:id`. The result keeps the server's
		 * error message, such as the one for a display mode the site does not have.
		 *
		 * On success the saved detail replaces the editing slot and the
		 * matching list row, so going back needs no refetch.
		 *
		 * @param id      FORM id to update.
		 * @param payload Editable subset to persist.
		 * @return Thunk resolving to an UpdateFormResult.
		 */
		updateForm(id: number, payload: UpdateFormPayload) {
			return async ({
				dispatch,
			}: {
				dispatch: (action: unknown) => unknown;
			}): Promise<UpdateFormResult> => {
				dispatch({ type: SET_EDITING_SAVING, saving: true });
				try {
					const data: Record<string, unknown> = {};
					if (payload.name !== undefined) {
						data.name = payload.name;
					}
					if (payload.slug !== undefined) {
						data.slug = payload.slug;
					}
					if (payload.status !== undefined) {
						data.status = payload.status;
					}
					if (payload.displayMode !== undefined) {
						data.display_mode = payload.displayMode;
					}
					if (payload.settings !== undefined) {
						data.settings = payload.settings;
					}

					const saved = (await apiFetch({
						path: `/blakol-cfw/v1/forms/${id}`,
						method: 'PUT',
						data,
					})) as FormDetail;

					dispatch({ type: SET_EDITING_FORM, form: saved });
					return { kind: 'saved', form: saved };
				} catch (e) {
					const apiError = e as Partial<RestApiError>;
					const message =
						apiError.message ?? 'Failed to save the FORM.';
					dispatch({ type: SET_EDITING_SAVING, saving: false });
					return { kind: 'error', message };
				}
			};
		},

		// --- Fields ------------------------------------------------

		/** Clear the fields slice when the edit page unmounts. */
		clearFields(): ClearFieldsAction {
			return { type: CLEAR_FIELDS };
		},

		/**
		 * Append a new draft field, saved on the next Save.
		 *
		 * @param field The new draft.
		 */
		addFieldLocal(field: FieldDraft): AddFieldLocalAction {
			return { type: ADD_FIELD_LOCAL, field };
		},

		/**
		 * Patch a draft field in place.
		 *
		 * @param localId Draft id.
		 * @param patch   Partial field props to merge.
		 */
		updateFieldLocal(
			localId: string,
			patch: Partial<FieldDraft>
		): UpdateFieldLocalAction {
			return { type: UPDATE_FIELD_LOCAL, localId, patch };
		},

		/**
		 * Mark a saved draft field deleted, or drop an unsaved one.
		 *
		 * @param localId Draft id.
		 */
		deleteFieldLocal(localId: string): DeleteFieldLocalAction {
			return { type: DELETE_FIELD_LOCAL, localId };
		},

		/**
		 * Point every rule that reads `fromKey` at `toKey` after a field key
		 * is renamed. Does nothing when the keys match or the old one is
		 * empty.
		 *
		 * The field editor dispatches this once, on OK, with the key the
		 * field had when the editor opened, since a half-typed key can
		 * collide with another field's.
		 *
		 * @param fromKey The key before the rename.
		 * @param toKey   The key after it.
		 */
		repointFieldKey(fromKey: string, toKey: string): RepointFieldKeyAction {
			return { type: REPOINT_FIELD_KEY, fromKey, toKey };
		},

		/**
		 * Duplicate a draft field and insert the clone right after it. The
		 * clone, built by {@link duplicateFieldDraft}, gets deep copies of
		 * config, pricing and conditions, a new unique key and localId, and
		 * no serverId, so it is created on the next Save.
		 *
		 * @param source The field draft to clone.
		 */
		duplicateFieldLocal(source: FieldDraft): DuplicateFieldLocalAction {
			return {
				type: DUPLICATE_FIELD_LOCAL,
				afterLocalId: source.localId,
				clone: duplicateFieldDraft(source),
			};
		},

		/**
		 * Reorder the visible drafts by localId.
		 *
		 * @param order localIds in their new order.
		 */
		reorderFields(order: string[]): ReorderFieldsAction {
			return { type: REORDER_FIELDS, order };
		},

		// --- Steps -------------------------------------------------

		/** Clear the steps slice when the edit page unmounts. */
		clearSteps(): ClearStepsAction {
			return { type: CLEAR_STEPS };
		},

		/**
		 * Append a new draft step, saved on the next Save.
		 *
		 * @param step The new draft.
		 */
		addStepLocal(step: StepDraft): AddStepLocalAction {
			return { type: ADD_STEP_LOCAL, step };
		},

		/**
		 * Patch a draft step in place.
		 *
		 * @param localId Draft id.
		 * @param patch   Partial step props to merge.
		 */
		updateStepLocal(
			localId: string,
			patch: Partial<StepDraft>
		): UpdateStepLocalAction {
			return { type: UPDATE_STEP_LOCAL, localId, patch };
		},

		/**
		 * Mark a saved draft step deleted, or drop an unsaved one.
		 *
		 * @param localId Draft id.
		 */
		deleteStepLocal(localId: string): DeleteStepLocalAction {
			return { type: DELETE_STEP_LOCAL, localId };
		},

		/**
		 * Reorder the visible step drafts by localId.
		 *
		 * @param order localIds in their new order.
		 */
		reorderSteps(order: string[]): ReorderStepsAction {
			return { type: REORDER_STEPS, order };
		},

		/**
		 * Deep-clone a step and its fields, for the canvas "clone node"
		 * action. The clone gets a new localId and key and joins no edges;
		 * each cloned field points at the new step.
		 *
		 * @param sourceLocalId localId of the step to clone.
		 */
		duplicateStepLocal(sourceLocalId: string) {
			return ({
				dispatch,
				select,
			}: {
				dispatch: (action: unknown) => unknown;
				select: {
					getStepDrafts: () => StepDraft[];
					getFieldDrafts: () => FieldDraft[];
				};
			}): void => {
				const source = select
					.getStepDrafts()
					.find((s) => s.localId === sourceLocalId && !s.deleted);
				if (!source) {
					return;
				}
				const clone = duplicateStepDraft(source);
				dispatch({ type: ADD_STEP_LOCAL, step: clone });
				select
					.getFieldDrafts()
					.filter((f) => f.stepId === sourceLocalId && !f.deleted)
					.forEach((f) => {
						dispatch({
							type: ADD_FIELD_LOCAL,
							field: {
								...duplicateFieldDraft(f),
								stepId: clone.localId,
							},
						});
					});
			};
		},

		// --- Routing graph -----------------------------------------

		/**
		 * Seed the routing slice from a graph, on load and after a save.
		 * Sets both the working copy and the saved baseline, and marks the
		 * slice loaded.
		 *
		 * @param graph The saved graph, or null for none.
		 */
		setRouting(graph: RoutingGraph | null): SetRoutingAction {
			return { type: SET_ROUTING, graph };
		},

		/**
		 * Replace the working graph as an edit; the saved baseline is left
		 * alone, so it counts as an unsaved change. The canvas first-open
		 * seed uses `setRouting()` instead, so opening the canvas does not
		 * show "Unsaved changes".
		 *
		 * @param graph The new working graph, or null.
		 */
		setRoutingLocal(graph: RoutingGraph | null): SetRoutingLocalAction {
			return { type: SET_ROUTING_LOCAL, graph };
		},

		/**
		 * Append a routing edge to the working graph.
		 *
		 * @param edge The edge (mint via {@link createRoutingEdge}).
		 */
		addEdgeLocal(edge: RoutingEdge): AddEdgeLocalAction {
			return { type: ADD_EDGE_LOCAL, edge };
		},

		/**
		 * Patch a routing edge in place, such as its condition or order.
		 *
		 * @param id    Edge id.
		 * @param patch Partial edge props to merge.
		 */
		updateEdgeLocal(
			id: string,
			patch: Partial<RoutingEdge>
		): UpdateEdgeLocalAction {
			return { type: UPDATE_EDGE_LOCAL, id, patch };
		},

		/**
		 * Remove a routing edge from the working graph.
		 *
		 * @param id Edge id.
		 */
		deleteEdgeLocal(id: string): DeleteEdgeLocalAction {
			return { type: DELETE_EDGE_LOCAL, id };
		},

		/**
		 * Set (or clear) the entry step key on the working graph.
		 *
		 * @param entry Entry step key, or null to run steps in order.
		 */
		setEntryLocal(entry: string | null): SetEntryLocalAction {
			return { type: SET_ENTRY_LOCAL, entry };
		},

		/** Clear the routing slice when the edit page unmounts. */
		clearRouting(): ClearRoutingAction {
			return { type: CLEAR_ROUTING };
		},

		// --- Attributes Router -------------------------------------

		/**
		 * Seed the Attributes Router slice, on load and after a save. Sets
		 * both the working copy and the saved baseline, and marks the slice
		 * loaded.
		 *
		 * @param sidecar The saved sidecar, or null for no router.
		 */
		setAttributesRouter(
			sidecar: AttributesRouterSidecar | null
		): SetAttrRouterAction {
			return { type: SET_ATTR_ROUTER, sidecar };
		},

		/**
		 * Replace the working sidecar as an edit, for example when the
		 * author picks the entry step. Counts as an unsaved change.
		 *
		 * @param sidecar The new working sidecar, or null.
		 */
		setAttributesRouterLocal(
			sidecar: AttributesRouterSidecar | null
		): SetAttrRouterLocalAction {
			return { type: SET_ATTR_ROUTER_LOCAL, sidecar };
		},

		/**
		 * Set the router's entry step key (the field-less router step).
		 *
		 * @param entry Entry step key, or null.
		 */
		setAttrRouterEntry(entry: string | null): SetAttrRouterEntryAction {
			return { type: SET_ATTR_ROUTER_ENTRY, entry };
		},

		/**
		 * Toggle `reset_on_variation_change`.
		 *
		 * @param reset Whether to clear entered values on variation change.
		 */
		setAttrRouterResetFlag(reset: boolean): SetAttrRouterResetAction {
			return { type: SET_ATTR_ROUTER_RESET, reset };
		},

		/**
		 * Append a branch group (mint its id with
		 * {@link createAttrRouterGroupId}).
		 *
		 * @param group The new group.
		 */
		addAttrRouterGroup(group: AttributesRouterGroup): AddAttrGroupAction {
			return { type: ADD_ATTR_GROUP, group };
		},

		/**
		 * Remove a branch group by id.
		 *
		 * @param id Group id.
		 */
		removeAttrRouterGroup(id: string): RemoveAttrGroupAction {
			return { type: REMOVE_ATTR_GROUP, id };
		},

		/**
		 * Patch a branch group in place: its name, conditions or target.
		 * The canvas `grp:` drag sets the target.
		 *
		 * @param id    Group id.
		 * @param patch Partial group props to merge.
		 */
		updateAttrRouterGroup(
			id: string,
			patch: Partial<AttributesRouterGroup>
		): UpdateAttrGroupAction {
			return { type: UPDATE_ATTR_GROUP, id, patch };
		},

		/** Clear the Attributes Router slice (router deleted or page unmount). */
		clearAttrRouter(): ClearAttrRouterAction {
			return { type: CLEAR_ATTR_ROUTER };
		},

		/**
		 * Load the shop's global product attributes (`GET /attributes`)
		 * for the group editor's dropdowns. Without the route the list stays
		 * empty.
		 *
		 * @return Thunk.
		 */
		fetchAttributes() {
			return async ({
				dispatch,
			}: {
				dispatch: (action: unknown) => unknown;
			}): Promise<void> => {
				dispatch({ type: SET_ATTRIBUTES_LOADING, loading: true });
				try {
					const rows = (await apiFetch({
						path: '/blakol-cfw/v1/attributes',
					})) as AttributeOption[];
					dispatch({ type: SET_ATTRIBUTES, rows });
				} catch (e) {
					const apiError = e as Partial<RestApiError>;
					dispatch({
						type: SET_ATTRIBUTES_ERROR,
						error:
							apiError.message ??
							'Failed to load product attributes.',
					});
				}
			};
		},

		/**
		 * Load a FORM's steps into the slice.
		 *
		 * @param formId FORM id.
		 * @return Thunk.
		 */
		fetchSteps(formId: number) {
			return async ({
				dispatch,
			}: {
				dispatch: (action: unknown) => unknown;
			}): Promise<void> => {
				dispatch({ type: SET_STEPS_LOADING, loading: true });
				try {
					const server = (await apiFetch({
						path: `/blakol-cfw/v1/forms/${formId}/steps`,
					})) as StepDetail[];
					dispatch({ type: SET_STEPS, server });
				} catch (e) {
					const apiError = e as Partial<RestApiError>;
					dispatch({
						type: SET_STEPS_ERROR,
						error: apiError.message ?? 'Failed to load the steps.',
					});
				}
			};
		},

		/**
		 * Load a FORM's fields into the slice.
		 *
		 * @param formId FORM id.
		 * @return Thunk.
		 */
		fetchFields(formId: number) {
			return async ({
				dispatch,
			}: {
				dispatch: (action: unknown) => unknown;
			}): Promise<void> => {
				dispatch({ type: SET_FIELDS_LOADING, loading: true });
				try {
					const server = (await apiFetch({
						path: `/blakol-cfw/v1/forms/${formId}/fields`,
					})) as FieldDetail[];
					dispatch({ type: SET_FIELDS, server });
				} catch (e) {
					const apiError = e as Partial<RestApiError>;
					dispatch({
						type: SET_FIELDS_ERROR,
						error: apiError.message ?? 'Failed to load the fields.',
					});
				}
			};
		},

		/**
		 * Load a whole FORM, with its steps and fields, in one request
		 * (`GET /forms/:id/graph`) into the editing, steps and fields slices.
		 *
		 * A single request means the builder never holds part of a FORM:
		 * when it fails, all three slices carry the error and the views show
		 * it instead of the editor, so an unloaded list can never be saved
		 * as empty.
		 *
		 * @param formId FORM id.
		 * @return Thunk.
		 */
		fetchGraph(formId: number) {
			return async ({
				dispatch,
			}: {
				dispatch: (action: unknown) => unknown;
			}): Promise<void> => {
				dispatch({ type: SET_EDITING_LOADING, loading: true });
				dispatch({ type: SET_FIELDS_LOADING, loading: true });
				dispatch({ type: SET_STEPS_LOADING, loading: true });
				try {
					const graph = (await apiFetch({
						path: `/blakol-cfw/v1/forms/${formId}/graph`,
					})) as FormGraph;
					// Steps and fields before the FORM: the views wait for the
					// FORM, and the Flow view seeds its arrows once all three
					// are in.
					dispatch({ type: SET_STEPS, server: graph.steps });
					dispatch({ type: SET_FIELDS, server: graph.fields });
					dispatch({ type: SET_EDITING_FORM, form: graph.form });
				} catch (e) {
					const apiError = e as Partial<RestApiError>;
					const error =
						apiError.message ?? 'Failed to load the FORM.';
					dispatch({ type: SET_STEPS_ERROR, error });
					dispatch({ type: SET_FIELDS_ERROR, error });
					dispatch({ type: SET_EDITING_ERROR, error });
				}
			};
		},

		/**
		 * Save the whole FORM in one request (`PUT /forms/:id/graph`): its
		 * own data plus every step and field, in screen order. The server
		 * applies it in one all-or-nothing transaction and returns the saved
		 * FORM, which resets the three slices.
		 *
		 * Each step and field is sent with its `localId` as `ref` (`srv-<id>`
		 * when saved, `local-…` when new); a field names its step and section
		 * by those refs, and the server maps them to ids. A reference to a
		 * step or section deleted this session is sent as unassigned.
		 *
		 * Refused when the FORM has not fully loaded; the server also
		 * refuses a body without its steps or fields list.
		 *
		 * @param formId FORM id.
		 * @param form   The FORM's own data, as `updateForm` takes it.
		 * @param window The edit lock's window id.
		 * @return Thunk resolving to a {@link SaveGraphResult}.
		 */
		saveGraph(formId: number, form: UpdateFormPayload, window: string) {
			return async ({
				dispatch,
				select,
			}: {
				dispatch: (action: unknown) => unknown;
				select: {
					getStepDrafts: () => StepDraft[];
					getFieldDrafts: () => FieldDraft[];
					areStepsLoaded: () => boolean;
					areFieldsLoaded: () => boolean;
				};
			}): Promise<SaveGraphResult> => {
				if (!select.areStepsLoaded() || !select.areFieldsLoaded()) {
					return {
						ok: false,
						message:
							'The FORM has not finished loading, so it cannot be saved. Reload the page and try again.',
						code: 'blakol_cfw_graph_not_loaded',
						holder: null,
					};
				}

				const steps = select.getStepDrafts().filter((d) => !d.deleted);
				const fields = select
					.getFieldDrafts()
					.filter((d) => !d.deleted);
				const stepRefs = new Set(steps.map((d) => d.localId));
				const sectionRefs = new Set(
					fields
						.filter((d) => d.type === 'section')
						.map((d) => d.localId)
				);

				const formBody: Record<string, unknown> = {};
				if (form.name !== undefined) {
					formBody.name = form.name;
				}
				if (form.slug !== undefined) {
					formBody.slug = form.slug;
				}
				if (form.status !== undefined) {
					formBody.status = form.status;
				}
				if (form.displayMode !== undefined) {
					formBody.display_mode = form.displayMode;
				}
				if (form.settings !== undefined) {
					formBody.settings = form.settings;
				}

				const data = {
					window,
					form: formBody,
					steps: steps.map((d) => ({
						ref: d.localId,
						step_key: d.key,
						title: d.title,
						description: d.description,
						nav_label: d.navLabel,
						branching_rules: d.branching
							? {
									condition: d.branching.condition,
									action: d.branching.action,
								}
							: null,
					})),
					fields: fields.map((d) => ({
						ref: d.localId,
						key: d.key,
						type: d.type,
						label: d.label,
						placeholder: d.placeholder,
						help_text: d.helpText,
						required: d.required,
						step_ref:
							d.stepId !== null && stepRefs.has(d.stepId)
								? d.stepId
								: null,
						parent_ref:
							d.parentFieldId !== null &&
							d.parentFieldId !== d.localId &&
							sectionRefs.has(d.parentFieldId)
								? d.parentFieldId
								: null,
						config: d.config,
						pricing: d.pricing,
						conditions: d.conditions,
					})),
				};

				dispatch({ type: SET_EDITING_SAVING, saving: true });
				try {
					const graph = (await apiFetch({
						path: `/blakol-cfw/v1/forms/${formId}/graph`,
						method: 'PUT',
						data,
					})) as FormGraph;
					dispatch({ type: SET_STEPS, server: graph.steps });
					dispatch({ type: SET_FIELDS, server: graph.fields });
					dispatch({ type: SET_EDITING_FORM, form: graph.form });
					return { ok: true, graph };
				} catch (e) {
					const apiError = e as Partial<RestApiError>;
					dispatch({ type: SET_EDITING_SAVING, saving: false });
					return {
						ok: false,
						message: apiError.message ?? 'Failed to save the FORM.',
						code: apiError.code ?? '',
						holder: apiError.data?.holder ?? null,
					};
				}
			};
		},
	},

	selectors: {
		/**
		 * Return the boot payload PHP printed on the page.
		 *
		 * @param state Store state.
		 * @return Boot payload from `window.blakolCfwAdmin`.
		 */
		getBoot(state: BuilderState): BlakolCfwAdminBoot {
			return state.boot;
		},

		/**
		 * Every FORM summary the last fetch returned, in REST order.
		 *
		 * @param state Store state.
		 */
		getForms(state: BuilderState): FormSummary[] {
			return state.forms.items;
		},

		/**
		 * How many FORMs the store currently knows about.
		 *
		 * @param state Store state.
		 */
		getFormCount(state: BuilderState): number {
			return state.forms.items.length;
		},

		/**
		 * True while an `apiFetch` for the FORM list is in flight.
		 *
		 * @param state Store state.
		 */
		areFormsLoading(state: BuilderState): boolean {
			return state.forms.loading;
		},

		/**
		 * Last fetch error (user-facing string), or null.
		 *
		 * @param state Store state.
		 */
		getFormsError(state: BuilderState): string | null {
			return state.forms.error;
		},

		/**
		 * Has the FORM list been fetched at least once?
		 *
		 * @param state Store state.
		 */
		haveFormsBeenFetched(state: BuilderState): boolean {
			return null !== state.forms.fetchedAt;
		},

		/**
		 * The FORM open on the edit page, as last saved, or null when
		 * nothing is loaded.
		 *
		 * @param state Store state.
		 */
		getEditingForm(state: BuilderState): FormDetail | null {
			return state.editing.form;
		},

		/**
		 * True while `GET /forms/:id` is in flight for the edit page.
		 *
		 * @param state Store state.
		 */
		isEditingFormLoading(state: BuilderState): boolean {
			return state.editing.loading;
		},

		/**
		 * True while a save is in flight (Save button busy).
		 *
		 * @param state Store state.
		 */
		isEditingFormSaving(state: BuilderState): boolean {
			return state.editing.saving;
		},

		/**
		 * Last edit-page load/save error (user-facing string), or null.
		 *
		 * @param state Store state.
		 */
		getEditingFormError(state: BuilderState): string | null {
			return state.editing.error;
		},

		// --- Fields ------------------------------------------------

		/**
		 * All draft fields, including those marked deleted.
		 *
		 * @param state Store state.
		 */
		getFieldDrafts(state: BuilderState): FieldDraft[] {
			return state.editingFields.drafts;
		},

		/**
		 * Visible draft fields in order, as the field list renders them.
		 *
		 * Memoized on the drafts array, which is replaced rather than edited
		 * in place, so `useSelect` callers do not re-render on every store
		 * change.
		 */
		getVisibleFields: createSelector(
			(state: BuilderState): FieldDraft[] =>
				state.editingFields.drafts.filter((d) => !d.deleted),
			(state: BuilderState) => [state.editingFields.drafts]
		),

		/**
		 * Why the FORM cannot be saved as it stands: a show/hide rule reads
		 * a field that comes after its own field. Null when every rule is in
		 * order. Both builder views check this before saving.
		 *
		 * @param state Store state.
		 * @return The message naming each rule and both of its fields, or null.
		 */
		getRuleOrderProblem(state: BuilderState): string | null {
			const fields = state.editingFields.drafts;
			const rules = findOutOfOrderRules(fields);
			return rules.length > 0
				? describeOutOfOrderRules(
						rules,
						fields,
						state.editingSteps.drafts.filter((d) => !d.deleted)
					)
				: null;
		},

		/**
		 * Every rule in the FORM that reads this field, by readable name, for
		 * the delete confirmation. Empty for a field with no key yet.
		 *
		 * @param state   Store state.
		 * @param localId Draft id of the field being deleted.
		 * @return Where its key is used.
		 */
		getFieldReferences(
			state: BuilderState,
			localId: string
		): FieldReferences {
			return collectFieldReferences(
				{
					fields: state.editingFields.drafts,
					steps: state.editingSteps.drafts,
					routing: state.routing.working,
					router: state.attributesRouter.working,
				},
				localId
			);
		},

		/**
		 * The last saved field snapshot, the baseline for dirty checks.
		 *
		 * @param state Store state.
		 */
		getServerFields(state: BuilderState): FieldDetail[] {
			return state.editingFields.server;
		},

		/**
		 * Has the fields slice been fetched at least once? Tells "not loaded
		 * yet" from "no fields"; the canvas routing seed waits for it before
		 * deciding whether the FORM uses a router.
		 *
		 * @param state Store state.
		 */
		areFieldsLoaded(state: BuilderState): boolean {
			return state.editingFields.loaded;
		},

		/**
		 * True while the field list is being fetched.
		 *
		 * @param state Store state.
		 */
		areFieldsLoading(state: BuilderState): boolean {
			return state.editingFields.loading;
		},

		/**
		 * Last field load or save error, or null.
		 *
		 * @param state Store state.
		 */
		getFieldsError(state: BuilderState): string | null {
			return state.editingFields.error;
		},

		/**
		 * Do the drafts differ from the saved snapshot? Covers additions,
		 * deletions, edits and reordering. Drives the Save button and the
		 * unsaved-changes guards.
		 *
		 * @param state Store state.
		 */
		areFieldsDirty(state: BuilderState): boolean {
			const { drafts, server } = state.editingFields;
			if (drafts.some((d) => d.deleted || d.serverId === null)) {
				return true;
			}
			const visible = drafts.filter((d) => !d.deleted);
			if (visible.length !== server.length) {
				return true;
			}
			const srvById = new Map(server.map((f) => [f.id, f]));
			for (let i = 0; i < visible.length; i++) {
				const d = visible[i];
				const s = d.serverId !== null ? srvById.get(d.serverId) : null;
				if (
					!s ||
					s.sortOrder !== i ||
					s.key !== d.key ||
					(s.label ?? '') !== d.label ||
					(s.placeholder ?? '') !== d.placeholder ||
					(s.helpText ?? '') !== d.helpText ||
					s.required !== d.required ||
					(s.stepId === null ? null : `srv-${s.stepId}`) !==
						d.stepId ||
					// Dragging a field into or out of a section can change only
					// parentFieldId, so it must be compared too.
					(s.parentFieldId === null
						? null
						: `srv-${s.parentFieldId}`) !== d.parentFieldId ||
					!fieldBlobsMatch(s, d)
				) {
					return true;
				}
			}
			return false;
		},

		/**
		 * The field-type catalogue from the boot payload, for the picker and
		 * the per-type settings panels.
		 *
		 * @param state Store state.
		 */
		getFieldTypeCatalog(
			state: BuilderState
		): BlakolCfwAdminBoot['fieldTypes'] {
			return state.boot.fieldTypes;
		},

		// --- Steps -------------------------------------------------

		/**
		 * All draft steps, including those marked deleted.
		 *
		 * @param state Store state.
		 */
		getStepDrafts(state: BuilderState): StepDraft[] {
			return state.editingSteps.drafts;
		},

		/**
		 * Visible step drafts in order, as the Steps panel renders them.
		 * Memoized like `getVisibleFields`.
		 */
		getVisibleSteps: createSelector(
			(state: BuilderState): StepDraft[] =>
				state.editingSteps.drafts.filter((d) => !d.deleted),
			(state: BuilderState) => [state.editingSteps.drafts]
		),

		/**
		 * The last saved step snapshot, the baseline for dirty checks.
		 *
		 * @param state Store state.
		 */
		getServerSteps(state: BuilderState): StepDetail[] {
			return state.editingSteps.server;
		},

		/**
		 * Has the steps slice been fetched at least once? Tells "not loaded
		 * yet" from "every step deleted".
		 *
		 * @param state Store state.
		 */
		areStepsLoaded(state: BuilderState): boolean {
			return state.editingSteps.loaded;
		},

		/**
		 * True while the step list is being fetched.
		 *
		 * @param state Store state.
		 */
		areStepsLoading(state: BuilderState): boolean {
			return state.editingSteps.loading;
		},

		/**
		 * Last step load or save error, or null.
		 *
		 * @param state Store state.
		 */
		getStepsError(state: BuilderState): string | null {
			return state.editingSteps.error;
		},

		/**
		 * Do the step drafts differ from the saved snapshot? Covers
		 * additions, deletions, edits and reordering. False until the slice
		 * is loaded.
		 *
		 * @param state Store state.
		 */
		areStepsDirty(state: BuilderState): boolean {
			const { drafts, server, loaded } = state.editingSteps;
			if (!loaded) {
				return false;
			}
			if (drafts.some((d) => d.deleted || d.serverId === null)) {
				return true;
			}
			const visible = drafts.filter((d) => !d.deleted);
			if (visible.length !== server.length) {
				return true;
			}
			const srvById = new Map(server.map((s) => [s.id, s]));
			for (let i = 0; i < visible.length; i++) {
				const d = visible[i];
				const s = d.serverId !== null ? srvById.get(d.serverId) : null;
				if (
					!s ||
					s.sortOrder !== i ||
					(s.title ?? '') !== d.title ||
					(s.description ?? '') !== d.description ||
					(s.navLabel ?? '') !== d.navLabel ||
					JSON.stringify(d.branching) !==
						JSON.stringify(normalizeStepBranching(s.branchingRules))
				) {
					return true;
				}
			}
			return false;
		},

		// --- Routing graph -----------------------------------------

		/**
		 * The working flow graph, or null when there is none.
		 *
		 * @param state Store state.
		 */
		getRouting(state: BuilderState): RoutingGraph | null {
			return state.routing.working;
		},

		/**
		 * The saved graph, the baseline for dirty checks, or null.
		 *
		 * @param state Store state.
		 */
		getServerRouting(state: BuilderState): RoutingGraph | null {
			return state.routing.server;
		},

		/**
		 * All edges of the working graph (empty when unrouted).
		 *
		 * @param state Store state.
		 */
		getEdges(state: BuilderState): RoutingEdge[] {
			return state.routing.working?.edges ?? [];
		},

		/**
		 * The working graph's entry step key, or null.
		 *
		 * @param state Store state.
		 */
		getEntryKey(state: BuilderState): string | null {
			return state.routing.working?.entry ?? null;
		},

		/**
		 * Outgoing edges for a source step key, sorted by `(order, id)` as
		 * the runtime does, so the canvas shows them in evaluation order.
		 *
		 * @param state   Store state.
		 * @param fromKey Source step key.
		 */
		getOutgoingEdges(state: BuilderState, fromKey: string): RoutingEdge[] {
			return (state.routing.working?.edges ?? [])
				.filter((e) => e.from === fromKey)
				.sort((a, b) =>
					a.order !== b.order
						? a.order - b.order
						: a.id.localeCompare(b.id)
				);
		},

		/**
		 * Does the working graph differ from the saved one? False until the
		 * slice is seeded.
		 *
		 * @param state Store state.
		 */
		isRoutingDirty(state: BuilderState): boolean {
			if (!state.routing.loaded) {
				return false;
			}
			return (
				JSON.stringify(state.routing.working) !==
				JSON.stringify(state.routing.server)
			);
		},

		// --- Attributes Router -------------------------------------

		/**
		 * The working Attributes Router sidecar, or null for no router.
		 *
		 * @param state Store state.
		 */
		getAttributesRouter(
			state: BuilderState
		): AttributesRouterSidecar | null {
			return state.attributesRouter.working;
		},

		/**
		 * Does the working sidecar differ from the saved one? False until
		 * the slice is seeded.
		 *
		 * @param state Store state.
		 */
		isAttributesRouterDirty(state: BuilderState): boolean {
			if (!state.attributesRouter.loaded) {
				return false;
			}
			return (
				JSON.stringify(state.attributesRouter.working) !==
				JSON.stringify(state.attributesRouter.server)
			);
		},

		/**
		 * The shop's global product attributes (GET /attributes rows).
		 *
		 * @param state Store state.
		 */
		getAttributes(state: BuilderState): AttributeOption[] {
			return state.attributes.rows;
		},

		/**
		 * Whether the attributes feed has been fetched at least once.
		 *
		 * @param state Store state.
		 */
		areAttributesLoaded(state: BuilderState): boolean {
			return state.attributes.loaded;
		},

		/**
		 * Step keys reachable from the entry over the working edges
		 * (breadth-first). Without a graph or entry, steps run in order and
		 * every visible step counts as reachable.
		 *
		 * @param state Store state.
		 */
		getReachableStepKeys(state: BuilderState): string[] {
			const visibleKeys = state.editingSteps.drafts
				.filter((d) => !d.deleted)
				.map((d) => d.key)
				.filter((k): k is string => k !== '');
			const graph = state.routing.working;
			if (!graph || !graph.entry) {
				return visibleKeys;
			}
			const adjacency = new Map<string, string[]>();
			graph.edges.forEach((e) => {
				const list = adjacency.get(e.from) ?? [];
				list.push(e.to);
				adjacency.set(e.from, list);
			});
			const seen = new Set<string>();
			const queue: string[] = [graph.entry];
			while (queue.length > 0) {
				const key = queue.shift();
				if (key === undefined || seen.has(key)) {
					continue;
				}
				seen.add(key);
				(adjacency.get(key) ?? []).forEach((to) => {
					if (!seen.has(to)) {
						queue.push(to);
					}
				});
			}
			return visibleKeys.filter((k) => seen.has(k));
		},
	},
});

/*
 * Register once. The `builder` and `builder-canvas` bundles may both
 * import this module; the first to run registers the store and the second
 * sees the window flag and skips. Both refer to the store by STORE_NAME.
 */
const storeRegistry = window as unknown as {
	__blakolCfwStoreRegistered?: boolean;
};
if (!storeRegistry.__blakolCfwStoreRegistered) {
	register(store);
	storeRegistry.__blakolCfwStoreRegistered = true;
}

export const builderStore: StoreDescriptor = store;

/**
 * Build a new draft field of a given type. The `key` gets a random suffix
 * (the server also rejects a duplicate key on Save with a 409); `config`
 * is a copy of the type's default from the boot catalogue.
 *
 * @param type          Field-type id.
 * @param defaultConfig The type's default config blob.
 * @param stepId        Owning step localId (multistep), or null.
 * @return A new FieldDraft with no serverId yet.
 */
export function createFieldDraft(
	type: string,
	defaultConfig: Record<string, unknown>,
	stepId: string | null = null
): FieldDraft {
	const suffix = Math.random().toString(36).slice(2, 7);
	return {
		localId: localFieldId(),
		serverId: null,
		key: `${type}_${suffix}`,
		type,
		label: '',
		placeholder: '',
		helpText: '',
		required: false,
		config: JSON.parse(JSON.stringify(defaultConfig ?? {})),
		pricing: null,
		conditions: null,
		stepId,
		parentFieldId: null,
		deleted: false,
	};
}

/**
 * Clone a draft field into a new draft, for the "duplicate" action.
 *
 * Config, pricing and conditions are deep-copied. The clone gets a new
 * `key`, because field keys are unique per FORM and hooks and conditions
 * rely on them, a new `localId` and no `serverId`. Everything else is kept,
 * and the label gets a " (copy)" suffix.
 *
 * @param source The field draft to clone.
 * @return A new FieldDraft with no serverId yet.
 */
export function duplicateFieldDraft(source: FieldDraft): FieldDraft {
	const suffix = Math.random().toString(36).slice(2, 7);
	const baseLabel = source.label ?? '';
	return {
		localId: localFieldId(),
		serverId: null,
		key: `${source.type}_${suffix}`,
		type: source.type,
		label: '' === baseLabel ? '' : `${baseLabel} (copy)`,
		placeholder: source.placeholder,
		helpText: source.helpText,
		required: source.required,
		config: JSON.parse(JSON.stringify(source.config ?? {})),
		pricing:
			source.pricing === null
				? null
				: JSON.parse(JSON.stringify(source.pricing)),
		conditions:
			source.conditions === null
				? null
				: JSON.parse(JSON.stringify(source.conditions)),
		stepId: source.stepId,
		parentFieldId: source.parentFieldId,
		deleted: false,
	};
}

/**
 * Build a new draft step. Its `key` comes from {@link draftStepKey} and is
 * sent as `step_key` on create, so a new node can be wired in the flow
 * graph before the first Save. The key is not shown in the UI.
 *
 * @param title Optional initial title.
 * @return A new StepDraft with no serverId yet.
 */
export function createStepDraft(title = ''): StepDraft {
	return {
		localId: localStepId(),
		serverId: null,
		key: draftStepKey(),
		title,
		description: '',
		navLabel: '',
		branching: null,
		deleted: false,
	};
}

/**
 * Clone a draft step into a new draft, for the canvas "clone node" action.
 *
 * The clone gets a new `localId`, a new `key` (the routing graph refers to
 * steps by key) and no `serverId`, and joins no edges. The title gets a
 * " (copy)" suffix; `duplicateStepLocal` clones the fields.
 *
 * @param source The step draft to clone.
 * @return A new StepDraft with no serverId yet.
 */
export function duplicateStepDraft(source: StepDraft): StepDraft {
	const baseTitle = source.title ?? '';
	return {
		localId: localStepId(),
		serverId: null,
		key: draftStepKey(),
		title: '' === baseTitle ? '' : `${baseTitle} (copy)`,
		description: source.description,
		navLabel: source.navLabel,
		branching:
			source.branching === null
				? null
				: JSON.parse(JSON.stringify(source.branching)),
		deleted: false,
	};
}

/**
 * Build a routing edge with a new id. `condition` starts as null, an
 * unconditional arrow; `order` places it among edges with the same source.
 *
 * @param from  Source step key.
 * @param to    Target step key.
 * @param order Evaluation order among edges sharing `from` (default 0).
 * @return A new RoutingEdge.
 */
export function createRoutingEdge(
	from: string,
	to: string,
	order = 0
): RoutingEdge {
	return { id: localEdgeId(), from, to, condition: null, order };
}

/**
 * Create the id for a new Attributes Router group (see
 * {@link localGroupId}). A plain function rather than a store action,
 * because dispatching a string makes Redux throw.
 *
 * @return A new group id.
 */
export function createAttrRouterGroupId(): string {
	return localGroupId();
}
