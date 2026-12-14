/**
 * Shared TypeScript types for the admin builder, used by both the UI
 * components and the data store.
 */

/**
 * One entry of the field-type catalogue in the boot payload
 * (`BuilderPage::field_type_catalog()`). Drives the "Add field" picker and
 * the per-type settings panels.
 */
export interface FieldTypeCatalogEntry {
	type: string;
	label: string;
	category: string;
	supports: string[];
	defaultConfig: Record<string, unknown>;
}

/**
 * Boot payload that PHP assigns to `window.blakolCfwAdmin`. Read on mount
 * and never changed afterwards.
 */
export interface BlakolCfwAdminBoot {
	restUrl: string;
	restNonce: string;
	fieldTypes: FieldTypeCatalogEntry[];
	/**
	 * The currency part of the frontend boot `context` (symbol, format,
	 * conversion rate), so the builder's prices format as on the storefront. When
	 * absent, `money.js` falls back to WooCommerce defaults.
	 */
	previewContext?: Record<string, unknown>;
	pluginVersion: string;
	/**
	 * Per-FORM defaults resolved from the Options Panel, in the shape of a
	 * FORM's `settings` JSON (`SettingsRepository::form_settings_defaults()`).
	 * The builder's `readX` helpers fall back to these for unset keys.
	 */
	settingsDefaults: Record<string, unknown>;
	/**
	 * The Options Panel's default display mode. Not part of
	 * `settingsDefaults`, because `display_mode` is a column rather than a
	 * `settings` key. Seeds the create-FORM picker.
	 */
	defaultDisplayMode?: FormDisplayMode;
}

/**
 * Summary row returned by `GET /wp-json/blakol-cfw/v1/forms`, matching
 * `Api\RestController::summarise_form()`. Used by the FORM list and the
 * create-FORM flow.
 *
 * Fields, settings and assignments are fetched by the edit page, not
 * included here.
 */
export interface FormSummary {
	id: number;
	uuid: string;
	name: string;
	slug: string;
	status: FormStatus;
	displayMode: FormDisplayMode;
	fieldsCount: number;
	version: number;
	updatedAt: string; // ISO-8601
	/**
	 * How many products this FORM wins on, and how many it is assigned to.
	 * Only on `GET /forms` rows, for the FORM list's "Wins on" column; the
	 * create and detail responses skip the conflict scan.
	 */
	winsCount?: number;
	assignedProductCount?: number;
	/**
	 * Who has this FORM open in the builder (its edit lock), or null. Only
	 * on `GET /forms` rows.
	 */
	editingBy?: FormLockHolder | null;
}

/**
 * The builder window holding a FORM's edit lock: the user's display name,
 * whether it is the viewing user (in another window), and whether that
 * window has unsaved changes.
 */
export interface FormLockHolder {
	name: string;
	self: boolean;
	dirty: boolean;
}

/**
 * A whole FORM as returned by `GET /forms/:id/graph`: the answers of
 * `GET /forms/:id`, `GET …/steps` and `GET …/fields` in one response.
 * `PUT …/graph` adds `idMap`, mapping each new step's or field's `localId`
 * to its saved id.
 */
export interface FormGraph {
	form: FormDetail;
	steps: StepDetail[];
	fields: FieldDetail[];
	idMap?: Record<string, number>;
}

/** FORM lifecycle status. Mirrors `Form::STATUS_*` in PHP. */
export type FormStatus = 'draft' | 'active' | 'archived';

/** FORM display mode. Mirrors `Form::DISPLAY_*` in PHP. */
export type FormDisplayMode =
	| 'embedded'
	| 'modal'
	| 'drawer'
	| 'fullpage'
	| 'multistep';

/**
 * Detail shape returned by `GET /wp-json/blakol-cfw/v1/forms/:id` and
 * `PUT .../forms/:id`, matching `Api\RestController::detail_form()`: the
 * summary plus the `settings` JSON and a few read-only fields.
 */
export interface FormDetail extends FormSummary {
	settings: Record<string, unknown>;
	authorId: number | null;
	createdAt: string; // ISO-8601
}

/**
 * Field record returned by `GET /wp-json/blakol-cfw/v1/forms/:id/fields`
 * (and `POST`/`PUT` results). Matches `Api\RestController::field_response()`.
 */
export interface FieldDetail {
	id: number;
	formId: number;
	parentFieldId: number | null;
	stepId: number | null;
	key: string;
	type: string;
	label: string | null;
	placeholder: string | null;
	helpText: string | null;
	required: boolean;
	sortOrder: number;
	config: Record<string, unknown>;
	pricing: Record<string, unknown> | null;
	conditions: Record<string, unknown> | null;
}

/**
 * Client-side working copy of a field in the builder. `serverId` is null
 * for a field added in this session and not saved yet; `localId` is a
 * stable client key for lists and drag and drop; `deleted` marks a saved
 * field for removal on the next Save.
 */
export interface FieldDraft {
	localId: string;
	serverId: number | null;
	key: string;
	type: string;
	label: string;
	placeholder: string;
	helpText: string;
	required: boolean;
	config: Record<string, unknown>;
	/**
	 * Pricing blob `{ mode, amount, options }`, or null for no price change.
	 */
	pricing: FieldPricing | null;
	/**
	 * Conditional-logic tree, or null for "always show". Free uses a single
	 * `FieldCondition` rule, or a nested `FieldConditionGroup` AND/OR
	 * tree. The engines read these shapes directly.
	 */
	conditions: FieldConditionNode | null;
	/**
	 * The owning step's client localId: `srv-<id>` for a saved step,
	 * `local-…` for one added this session, or null when unassigned. A
	 * localId rather than the server id lets a field go into a new step
	 * before either is saved; Save resolves it once the steps exist. Ignored
	 * unless the FORM has `settings.is_multistep === true`.
	 */
	stepId: string | null;
	/**
	 * The owning section's client localId, or null for a top-level field.
	 * Same convention as `stepId`; Save resolves it to the section's server
	 * id and stores it as `parent_field_id`. Null outside a section.
	 */
	parentFieldId: string | null;
	deleted: boolean;
}

/**
 * Step record returned by `GET /forms/:id/steps` (and `POST`/`PUT`
 * results). Matches `Api\RestController::step_response()`.
 */
export interface StepDetail {
	id: number;
	formId: number;
	key: string;
	title: string | null;
	description: string | null;
	/** Short stepper label; when null the runtime uses the title. */
	navLabel: string | null;
	sortOrder: number;
	/** The step's branching rule, raw from the server, or null. */
	branchingRules: Record<string, unknown> | null;
}

/**
 * A step's branching rule. `condition` uses the same tree as a field's
 * `conditions`; `action` is `'skip'` (skip this step when the condition
 * holds).
 *
 * Routing between steps lives on {@link RoutingEdge}s, so the REST API
 * rejects the `'jump_to_step:<stepKey>'` action. The type still accepts it
 * so older drafts parse.
 */
export interface StepBranching {
	condition: FieldConditionNode | null;
	action: string;
}

/**
 * Client-side working copy of a step, staged like `FieldDraft`: `serverId`
 * is null for a step added this session; `localId` is the client key for
 * lists, drag and drop and the field-to-step link (see `FieldDraft.stepId`);
 * `deleted` marks a saved step for removal on the next Save.
 */
export interface StepDraft {
	localId: string;
	serverId: number | null;
	key: string;
	title: string;
	description: string;
	/** Short stepper label; when empty the runtime uses the title. */
	navLabel: string;
	/**
	 * Branching rule, or null for none. Steps are referenced by their
	 * stable `key`, which a new step only gets once the FORM is saved.
	 */
	branching: StepBranching | null;
	deleted: boolean;
}

/**
 * One directed edge of the flow graph. Endpoints are stable step `key`s, so
 * reordering does not break them. `condition` uses the same tree as a
 * field's `conditions`; `null` makes it the unconditional fallback arrow
 * for its `from` node. Edges sharing a `from` are tried in ascending
 * `order` and the first match wins; both runtimes sort by `(order, id)`.
 */
export interface RoutingEdge {
	id: string;
	from: string;
	to: string;
	condition: FieldConditionNode | null;
	order: number;
}

/**
 * A FORM's stored flow graph, under `settings.routing` (next to
 * `canvas_positions`). `entry` is the step `key` the runtime starts at;
 * `null`, or no `routing` at all, means steps run in order. A step that is
 * neither `entry` nor on any edge is unconnected.
 */
export interface RoutingGraph {
	version: number;
	entry: string | null;
	edges: RoutingEdge[];
}

/**
 * One named branch group of an Attributes Router: a unique `name`
 * (the canvas lane label), a `conditions` tree over `__attribute_<slug>__`
 * rules (null for the catch-all "anything else" lane), and a `target`
 * branch step `key` (null for an empty branch). The server compiles each
 * group into one `settings.routing` edge, in group order.
 */
export interface AttributesRouterGroup {
	id: string;
	name: string;
	conditions: FieldConditionNode | null;
	target: string | null;
}

/**
 * The `settings.attributes_router` data, which is what the canvas
 * edits. `entry` is the field-less router step's `key` and the flow graph
 * entry. `RestController::apply_attributes_router` rebuilds
 * `settings.routing` from it on every save, so the entry's edges are never
 * edited directly. Absent when there is no router.
 */
export interface AttributesRouterSidecar {
	entry: string | null;
	reset_on_variation_change: boolean;
	groups: AttributesRouterGroup[];
}

/**
 * One row of `GET /blakol-cfw/v1/attributes`: a global product attribute
 * and its terms, for the group editor's condition dropdowns. `slug` is the
 * taxonomy (`pa_color`), which the builder wraps as the
 * `__attribute_pa_color__` condition source; a term's `slug` is stored as
 * the condition value.
 */
export interface AttributeOption {
	slug: string;
	label: string;
	terms: Array<{ slug: string; label: string }>;
}

/** One quantity bracket for tiered/bulk pricing. */
export interface PricingTier {
	min: number;
	amount: number;
}

/**
 * Lookup-table config. 1D: `cells[row]=price`; 2D:
 * `cells[row][col]=price`. `rowField` and `colField` name sibling fields
 * whose values index the grid; an empty `rowField` uses this field's own
 * value.
 */
export interface PricingLookup {
	dimensions: 1 | 2;
	rowField: string;
	colField: string;
	cells: Record<string, number | Record<string, number>>;
}

/**
 * One option's own pricing inside a `per_option` field: a mode and
 * an amount. Whole-field modes (formula, lookup, tiered, …) are not
 * allowed here, matching `PricingSanitizer::PER_OPTION_MODES`.
 */
export interface PerOptionPricingEntry {
	mode: 'flat' | 'percentage' | 'override_base';
	amount: number;
}

/**
 * Pricing config for one field. Free uses `none`, `flat` or `percentage`
 * with `amount`; other modes carry their own keys, and
 * `Api\Sanitizer\PricingSanitizer` turns a mode the site does not have
 * into `none`.
 *
 * A whole-field mode charges its one `amount`, on a choice field whichever
 * option is chosen. `options` is used only by `per_option`, where each
 * option has its own `{mode, amount}` entry; `Domain\PricingShape` on the
 * server upgrades older blobs.
 */
export interface FieldPricing {
	mode:
		| 'none'
		| 'flat'
		| 'percentage'
		| 'per_character'
		| 'per_word'
		| 'formula'
		| 'lookup'
		| 'override_base'
		| 'customer_defined'
		| 'tiered'
		| 'per_role'
		| 'per_option';
	amount: number;
	options: Record<string, number | PerOptionPricingEntry>;
	/** `formula` mode: a FormulaParser expression. */
	formula?: string;
	/** `lookup` mode: the grid. */
	lookup?: PricingLookup;
	/** `tiered` mode: quantity brackets. */
	tiers?: PricingTier[];
	/** `per_role` mode: role slug to amount. */
	roles?: Record<string, number>;
	/** `per_role` mode: fallback for unlisted roles. */
	default?: number;
	/** `customer_defined` mode: lower and upper bounds. */
	min?: number;
	max?: number;
}

/**
 * A single conditional-logic rule: show this field when
 * `<field> <operator> <value>`, one such rule per field (or an AND/OR
 * group). The shape is what `RuleParser::parse_single()`
 * normalizes and `ConditionalLogic.js` evaluates. `value` is unused for
 * `is_empty` and `is_not_empty`.
 */
export interface FieldCondition {
	field: string;
	operator:
		| 'equals'
		| 'not_equals'
		| 'contains'
		| 'is_empty'
		| 'is_not_empty'
		// Operators the site may not have; saving one it lacks is refused.
		| 'greater_than'
		| 'less_than'
		| 'in_list'
		| 'not_in_list'
		| 'matches_regex';
	value: string;
}

/**
 * AND/OR rule group. `rules` are single rules (`FieldCondition`) or
 * nested groups. A site without groups turns one into "always show".
 */
export interface FieldConditionGroup {
	logic: 'and' | 'or';
	rules: FieldConditionNode[];
}

/** A condition tree node: a single rule or a group. */
export type FieldConditionNode = FieldCondition | FieldConditionGroup;

/**
 * One row of `GET /wp-json/blakol-cfw/v1/forms/:id/assignments`, shown on
 * the FORM edit page's Assignments tab. Matches
 * `Api\RestController::list_form_assignments()`. The server fills `label`
 * (product title, term name or "All products"), so no extra requests are
 * needed.
 */
export interface FormAssignmentRow {
	id: number;
	objectType: 'product' | 'category' | 'tag' | 'all';
	objectId: number | null;
	label: string;
	priority: number;
	isEnabled: boolean;
}

/** Assignment target type, shared by assignment and conflict rows. */
export type AssignmentObjectType = 'product' | 'category' | 'tag' | 'all';

/**
 * One FORM matching a product in a conflict row of
 * `GET /wp-json/blakol-cfw/v1/forms/:id/conflicts`.
 */
export interface FormConflictMatch {
	formId: number;
	formName: string;
	objectType: AssignmentObjectType;
	priority: number;
}

/** One product where two or more FORMs compete. */
export interface FormConflictProduct {
	productId: number;
	productName: string;
	winnerFormId: number;
	matched: FormConflictMatch[];
}

/**
 * The per-FORM conflict report from
 * `GET /wp-json/blakol-cfw/v1/forms/:id/conflicts`, matching
 * `Api\RestController::get_form_conflicts()`. `neverWins` drives the
 * edit-page warning; `capped` means the product scan hit the server's
 * limit.
 */
export interface FormConflictReport {
	winsCount: number;
	assignedProductCount: number;
	neverWins: boolean;
	capped: boolean;
	products: FormConflictProduct[];
}

/**
 * One product category or tag term, a row of
 * `GET /wp-json/blakol-cfw/v1/terms`. `count` is the number of products in
 * the term, shown as a hint in the bulk-rule picker.
 */
export interface TaxonomyTerm {
	id: number;
	name: string;
	count: number;
}

declare global {
	interface Window {
		blakolCfwAdmin?: BlakolCfwAdminBoot;
	}
}

export {};
