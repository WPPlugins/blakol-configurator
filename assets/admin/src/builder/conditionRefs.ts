/**
 * Helpers for condition trees that reference a field by its key.
 *
 * A field key can be used in four places, all with the same tree shape and
 * all checked by `Api\Sanitizer\ConditionSanitizer`:
 *
 *   - a field's own show/hide rule      (`FieldDraft.conditions`)
 *   - a step's skip rule                (`StepDraft.branching.condition`)
 *   - a flow arrow                      (`RoutingEdge.condition`)
 *   - an Attributes Router group        (`AttributesRouterGroup.conditions`)
 *
 * The server rejects the whole save when a rule names a field that is not in
 * the FORM, so the store uses these to prune or repoint rules when a field is
 * deleted or renamed. The functions are pure.
 */

import type {
	AttributesRouterSidecar,
	FieldCondition,
	FieldConditionGroup,
	FieldConditionNode,
	FieldDraft,
	RoutingGraph,
	StepDraft,
} from './types';

// Is this node a single rule rather than a group? A line comment, because
// jsdoc/require-param can't be satisfied for a type-guard parameter.
export function isConditionLeaf(
	node: FieldConditionNode | null | undefined
): node is FieldCondition {
	return !!node && 'operator' in node;
}

/**
 * Does this tree reference `key` as a rule source anywhere in it?
 *
 * @param node The condition tree (or null).
 * @param key  The field key to look for.
 * @return True when at least one leaf reads that field.
 */
export function conditionUsesField(
	node: FieldConditionNode | null | undefined,
	key: string
): boolean {
	if (!node || '' === key) {
		return false;
	}
	if (isConditionLeaf(node)) {
		return node.field === key;
	}
	return node.rules.some((rule) => conditionUsesField(rule, key));
}

/**
 * The same tree with every rule that reads `key` removed.
 *
 * Only the rules that name the field are removed; the rest of the tree stays.
 * A group left empty is dropped too, so a tree that only used this field
 * becomes null, meaning "no rule".
 *
 * @param node The condition tree (or null).
 * @param key  The field key to remove.
 * @return The pruned tree, or null when nothing is left of it.
 */
export function pruneFieldFromCondition(
	node: FieldConditionNode | null | undefined,
	key: string
): FieldConditionNode | null {
	if (!node) {
		return null;
	}
	if ('' === key) {
		return node;
	}
	if (isConditionLeaf(node)) {
		return node.field === key ? null : node;
	}
	const rules = node.rules
		.map((rule) => pruneFieldFromCondition(rule, key))
		.filter((rule): rule is FieldConditionNode => null !== rule);
	if (0 === rules.length) {
		return null;
	}
	// Return the same node when nothing changed: callers compare by identity
	// to find which rules were rewritten.
	if (
		rules.length === node.rules.length &&
		rules.every((rule, i) => rule === node.rules[i])
	) {
		return node;
	}
	return { ...node, rules } as FieldConditionGroup;
}

/**
 * The same tree with every reference to `from` pointed at `to`.
 *
 * Used when a field key is renamed; nothing else about the rules changes.
 *
 * @param node The condition tree (or null).
 * @param from The old field key.
 * @param to   The new field key.
 * @return The repointed tree (or null when there was none).
 */
export function repointFieldInCondition(
	node: FieldConditionNode | null | undefined,
	from: string,
	to: string
): FieldConditionNode | null {
	if (!node || '' === from || from === to) {
		return node ?? null;
	}
	if (isConditionLeaf(node)) {
		return node.field === from ? { ...node, field: to } : node;
	}
	const rules = node.rules.map(
		(rule) => repointFieldInCondition(rule, from, to) as FieldConditionNode
	);
	// Same node when nothing changed, as in `pruneFieldFromCondition`.
	if (rules.every((rule, i) => rule === node.rules[i])) {
		return node;
	}
	return { ...node, rules } as FieldConditionGroup;
}

/**
 * Everywhere one field is used as a condition source, by readable name.
 * The delete confirmation lists these.
 */
export interface FieldReferences {
	/** Other fields whose show/hide rule reads it (label, else key). */
	fields: string[];
	/** Steps whose skip rule reads it (title, else key). */
	steps: string[];
	/** Flow arrows whose rule reads it, as "from → to" step keys. */
	edges: string[];
	/** Attributes Router groups whose rule reads it, by group name. */
	routerGroups: string[];
}

/** An empty reference set. */
export function emptyReferences(): FieldReferences {
	return { fields: [], steps: [], edges: [], routerGroups: [] };
}

/**
 * Whether a reference set has any entries.
 *
 * @param refs The reference set.
 * @return True when no rule anywhere reads the field.
 */
export function hasReferences(refs: FieldReferences): boolean {
	return (
		refs.fields.length > 0 ||
		refs.steps.length > 0 ||
		refs.edges.length > 0 ||
		refs.routerGroups.length > 0
	);
}

/** The working copies a reference sweep has to look through. */
export interface ConditionRefSources {
	fields: FieldDraft[];
	steps: StepDraft[];
	routing: RoutingGraph | null;
	router: AttributesRouterSidecar | null;
}

/**
 * Every rule that reads the field with this draft id, by readable name.
 *
 * A field with no key yet is referenced by nothing.
 *
 * @param src     The FORM's working copies.
 * @param localId Draft id of the field in question.
 * @return Where its key is used.
 */
export function collectFieldReferences(
	src: ConditionRefSources,
	localId: string
): FieldReferences {
	const out = emptyReferences();
	const target = src.fields.find((d) => d.localId === localId);
	const key = target ? target.key : '';
	if ('' === key) {
		return out;
	}

	src.fields.forEach((d) => {
		if (
			d.localId === localId ||
			d.deleted ||
			!conditionUsesField(d.conditions, key)
		) {
			return;
		}
		out.fields.push(d.label || d.key);
	});

	src.steps.forEach((st) => {
		if (
			st.deleted ||
			!st.branching ||
			!conditionUsesField(st.branching.condition, key)
		) {
			return;
		}
		out.steps.push(st.title || st.key);
	});

	(src.routing?.edges ?? []).forEach((e) => {
		if (conditionUsesField(e.condition, key)) {
			out.edges.push(`${e.from} → ${e.to}`);
		}
	});

	(src.router?.groups ?? []).forEach((g) => {
		if (conditionUsesField(g.conditions, key)) {
			out.routerGroups.push(g.name || g.id);
		}
	});

	return out;
}
