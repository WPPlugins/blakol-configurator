/**
 * The rule that a field's show/hide rule can only read a field that comes
 * before it. This prevents loops (A shown by B, B shown by A) and keeps a
 * rule from reading a field the shopper has not reached yet.
 *
 * The check lives in the builder because only the builder holds the whole
 * FORM in the order about to be saved; the server saves one field at a time
 * and does not check order (`Api\Sanitizer\ConditionSanitizer`). Two places
 * use these helpers, so they always agree:
 *
 *   - the rule editor's list of fields a rule may read (`earlierFields()`),
 *     and its message for a rule whose field is not in that list
 *     (`sourceProblem()`, `describeSourceProblem()`);
 *   - the check before Save, which sends nothing while a rule is out of
 *     order and names both fields (`findOutOfOrderRules()`,
 *     `describeOutOfOrderRules()`).
 *
 * "Before" means the FORM's flat order: the fields as the builder lists
 * them, with a Section's fields right after their Section, as in PHP
 * `FieldRepository::find_runtime_fields()`.
 *
 * No store and no React. Tested by `condition-order.test.js`.
 */

import { __, _n, sprintf } from '@wordpress/i18n';

import { isConditionLeaf } from './conditionRefs';
import type { FieldConditionNode, FieldDraft, StepDraft } from './types';

/** What is wrong with the field a rule reads. */
export type SourceProblem = 'after' | 'self' | 'missing';

/** One rule that reads a field it may not read. */
export interface OutOfOrderRule {
	/** The field the rule is on. */
	owner: FieldDraft;
	/** The field the rule reads. */
	source: FieldDraft;
	problem: 'after' | 'self';
}

/**
 * The FORM's fields in flat order: top-level fields as listed, each
 * Section's fields right after their Section. Deleted drafts are left out.
 *
 * @param fields The field drafts, in builder order.
 * @return The same fields, flattened.
 */
export function flatFieldOrder(fields: FieldDraft[]): FieldDraft[] {
	const visible = fields.filter((f) => !f.deleted);
	const sections = new Set(
		visible.filter((f) => 'section' === f.type).map((f) => f.localId)
	);
	const isTopLevel = (f: FieldDraft): boolean =>
		null === f.parentFieldId || !sections.has(f.parentFieldId);

	const out: FieldDraft[] = [];
	visible.filter(isTopLevel).forEach((top) => {
		out.push(top);
		if ('section' === top.type) {
			visible
				.filter((child) => child.parentFieldId === top.localId)
				.forEach((child) => out.push(child));
		}
	});
	return out;
}

/**
 * The fields that come before `owner`, the only ones its rule may read. A
 * field not in the list yet (being created) has every field before it.
 *
 * @param fields The field drafts, in builder order.
 * @param owner  The field whose rule it is.
 * @return The earlier fields, in flat order.
 */
export function earlierFields(
	fields: FieldDraft[],
	owner: FieldDraft
): FieldDraft[] {
	const flat = flatFieldOrder(fields);
	const at = flat.findIndex((f) => f.localId === owner.localId);
	return -1 === at
		? flat.filter((f) => f.localId !== owner.localId)
		: flat.slice(0, at);
}

/**
 * Every field key a condition tree reads, once each.
 *
 * @param node The tree (or null).
 * @param into Collector.
 * @return The keys.
 */
function sourceKeys(
	node: FieldConditionNode | null | undefined,
	into: Set<string> = new Set()
): Set<string> {
	if (!node) {
		return into;
	}
	if (isConditionLeaf(node)) {
		if (node.field) {
			into.add(node.field);
		}
		return into;
	}
	node.rules.forEach((rule) => sourceKeys(rule, into));
	return into;
}

/**
 * What is wrong with `key` as the field for `owner`'s rule to read, or null
 * when it is fine: a field that comes before `owner`, or a context source
 * such as the cart total, which is not a field.
 *
 * @param fields The field drafts, in builder order.
 * @param owner  The field whose rule it is.
 * @param key    The field key the rule reads.
 * @return The problem and the field it concerns (null when no such field).
 */
export function sourceProblem(
	fields: FieldDraft[],
	owner: FieldDraft,
	key: string
): { problem: SourceProblem; source: FieldDraft | null } | null {
	const flat = flatFieldOrder(fields);
	const source = flat.find((f) => f.key === key) ?? null;
	if (!source) {
		// Keys such as `__cart_total__` or `__attribute_pa_size__` name a
		// context source, not a field, so their position does not matter.
		return /^__.+__$/.test(key)
			? null
			: { problem: 'missing', source: null };
	}
	if (source.localId === owner.localId) {
		return { problem: 'self', source };
	}
	const ownerAt = flat.findIndex((f) => f.localId === owner.localId);
	if (-1 !== ownerAt && flat.indexOf(source) > ownerAt) {
		return { problem: 'after', source };
	}
	return null;
}

/**
 * Every show/hide rule in the FORM that reads its own field or a field that
 * comes after it. Keys that name no field are not reported: a context
 * source is not a field, and a key left by a deleted field is handled
 * elsewhere.
 *
 * @param fields The field drafts, in builder order.
 * @return The offending rules, in flat order of their fields.
 */
export function findOutOfOrderRules(fields: FieldDraft[]): OutOfOrderRule[] {
	const out: OutOfOrderRule[] = [];
	flatFieldOrder(fields).forEach((owner) => {
		sourceKeys(owner.conditions).forEach((key) => {
			const found = sourceProblem(fields, owner, key);
			if (found && found.source && 'missing' !== found.problem) {
				out.push({
					owner,
					source: found.source,
					problem: found.problem,
				});
			}
		});
	});
	return out;
}

/**
 * A field's name as the author knows it: `Step — Label`, as in the rule
 * editor's list, or its key when it has no label. The key is added when
 * another field would read exactly the same.
 *
 * @param field  The field to name.
 * @param fields Every field draft (to spot a namesake).
 * @param steps  The FORM's steps, for the step title.
 * @return The name, unambiguous within the FORM.
 */
export function fieldName(
	field: FieldDraft,
	fields: FieldDraft[],
	steps: StepDraft[]
): string {
	const plain = (f: FieldDraft): string => {
		const label = (f.label || '').trim() || f.key;
		const step = f.stepId
			? steps.find((s) => s.localId === f.stepId)
			: undefined;
		const title = step ? (step.title || step.navLabel || '').trim() : '';
		return title
			? sprintf(
					/* translators: 1: step title, 2: field label */
					__('%1$s — %2$s', 'blakol-configurator'),
					title,
					label
				)
			: label;
	};
	const name = plain(field);
	const hasNamesake = fields.some(
		(f) => !f.deleted && f.localId !== field.localId && plain(f) === name
	);
	return hasNamesake && field.key
		? sprintf(
				/* translators: 1: field name, 2: field key */
				__('%1$s (key: %2$s)', 'blakol-configurator'),
				name,
				field.key
			)
		: name;
}

/**
 * The message shown instead of saving, naming every rule that is out of
 * order and both of its fields.
 *
 * @param rules  From `findOutOfOrderRules()`; at least one.
 * @param fields Every field draft.
 * @param steps  The FORM's steps.
 * @return One message.
 */
export function describeOutOfOrderRules(
	rules: OutOfOrderRule[],
	fields: FieldDraft[],
	steps: StepDraft[]
): string {
	const name = (f: FieldDraft): string => fieldName(f, fields, steps);

	if (1 === rules.length) {
		const { owner, source, problem } = rules[0];
		return 'self' === problem
			? sprintf(
					/* translators: 1: the field the rule is on. */
					__(
						'Not saved: the rule on “%1$s” reads that same field. A rule can only read a field that comes before its own field. To fix it, open “%1$s” → Conditional logic and pick another field, or turn the rule off.',
						'blakol-configurator'
					),
					name(owner)
				)
			: sprintf(
					/* translators: 1: the field the rule is on, 2: the field the rule reads. */
					__(
						'Not saved: the rule on “%1$s” reads “%2$s”, but “%2$s” now comes after “%1$s”. A rule can only read a field that comes before its own field. To fix it, move “%2$s” back before “%1$s”, or open “%1$s” → Conditional logic and pick another field (or turn the rule off).',
						'blakol-configurator'
					),
					name(owner),
					name(source)
				);
	}

	const list = rules
		.map(({ owner, source, problem }) =>
			'self' === problem
				? sprintf(
						/* translators: %s: field name. */
						__(
							'the rule on “%s” reads that same field',
							'blakol-configurator'
						),
						name(owner)
					)
				: sprintf(
						/* translators: 1: the field the rule is on, 2: the field the rule reads. */
						__(
							'the rule on “%1$s” reads “%2$s”, which now comes after it',
							'blakol-configurator'
						),
						name(owner),
						name(source)
					)
		)
		.join('; ');
	return sprintf(
		/* translators: 1: number of rules, 2: the list of rules, each naming its two fields. */
		_n(
			'Not saved: %1$d rule reads a field it cannot read: %2$s. A rule can only read a field that comes before its own field. To fix it, move the field it reads back before it, or open the field the rule is on → Conditional logic and pick another field (or turn the rule off).',
			'Not saved: %1$d rules read a field they cannot read: %2$s. A rule can only read a field that comes before its own field. To fix each one, move the field it reads back before it, or open the field the rule is on → Conditional logic and pick another field (or turn the rule off).',
			rules.length,
			'blakol-configurator'
		),
		rules.length,
		list
	);
}

/** What the rule editor shows for a field its list cannot offer. */
export interface SourceProblemText {
	/** The option's label in the "Field" list. */
	label: string;
	/** The sentence under the rule: what is wrong and how to fix it. */
	help: string;
}

/**
 * The rule editor's wording for a rule whose field is not in its list: one
 * for a field placed after, one for the field itself, one for a missing key.
 *
 * @param fields Every field draft.
 * @param steps  The FORM's steps.
 * @param owner  The field whose rule it is.
 * @param key    The field key the rule reads.
 * @return Label and help, or null when the key is fine.
 */
export function describeSourceProblem(
	fields: FieldDraft[],
	steps: StepDraft[],
	owner: FieldDraft,
	key: string
): SourceProblemText | null {
	const found = sourceProblem(fields, owner, key);
	if (!found) {
		return null;
	}
	const ownerName = fieldName(owner, fields, steps);

	if ('after' === found.problem && found.source) {
		const sourceName = fieldName(found.source, fields, steps);
		return {
			label: sprintf(
				/* translators: %s: field name. */
				__('%s — now comes after this field', 'blakol-configurator'),
				sourceName
			),
			help: sprintf(
				/* translators: 1: the field the rule reads, 2: the field the rule is on. */
				__(
					'This rule cannot read “%1$s”, because “%1$s” now comes after “%2$s”. A rule can only read a field that comes before its own field. Move “%1$s” back before “%2$s”, or pick another field here. The FORM cannot be saved until then.',
					'blakol-configurator'
				),
				sourceName,
				ownerName
			),
		};
	}

	if ('self' === found.problem) {
		return {
			label: sprintf(
				/* translators: %s: field name. */
				__('%s — this field itself', 'blakol-configurator'),
				ownerName
			),
			help: __(
				'A rule cannot read its own field. Pick another field here. The FORM cannot be saved until then.',
				'blakol-configurator'
			),
		};
	}

	return {
		label: sprintf(
			/* translators: %s: the field key the rule points at. */
			__('%s — field not in this FORM', 'blakol-configurator'),
			key
		),
		help: sprintf(
			/* translators: %s: the field key the rule points at. */
			__(
				'No field in this FORM has the key “%s” — the field was deleted or its key was changed. Pick another field here, or remove this rule. The FORM cannot be saved until then.',
				'blakol-configurator'
			),
			key
		),
	};
}
