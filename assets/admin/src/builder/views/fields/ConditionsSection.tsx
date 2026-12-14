/**
 * The collapsible "Conditional logic" block of the field editor: one rule,
 * "show this field when `<field> <operator> <value>`". Another bundle may
 * replace the whole block (`setConditionsSection()` in `../../registry`).
 */

import {
	SelectControl,
	TextControl,
	ToggleControl,
} from '@wordpress/components';
import { useSelect } from '@wordpress/data';
import { __, sprintf } from '@wordpress/i18n';

import { SectionPanel } from '../../components/SectionPanel';
import {
	describeSourceProblem,
	earlierFields,
	type SourceProblemText,
} from '../../conditionOrder';
import { fieldTypeTraits } from '../../registry';
import { STORE_NAME } from '../../store';
import type {
	FieldCondition,
	FieldConditionNode,
	FieldDraft,
	StepDraft,
} from '../../types';
import { normalizeOptionRows } from './OptionsEditor';

interface ConditionsSectionProps {
	field: FieldDraft;
	onPatch: (patch: Partial<FieldDraft>) => void;
}

/** A selectable source: an eligible earlier field. */
export interface SourceOption {
	value: string;
	label: string;
}

const CHOICE_TYPES = ['select', 'radio', 'checkbox_group'];

export const NO_VALUE_OPERATORS = ['is_empty', 'is_not_empty'];

/**
 * The show/hide toggle's label. It stays the same in both states and says
 * what switching it on does; the help line says what off means.
 */
export function toggleLabel(): string {
	return __('Enable the Conditional Logic', 'blakol-configurator');
}

/**
 * What the off state means: no rule, the field is always shown.
 */
export function toggleHelp(): string {
	return __('Off: the field is always shown.', 'blakol-configurator');
}

/**
 * Text for the header badge, or null for none. A rule tree is too long for
 * a badge, so it only shows whether the field has a rule at all.
 *
 * @param enabled Whether the field has a stored condition.
 * @return The badge text, or null for no badge.
 */
export function conditionsBadge(enabled: boolean): string | null {
	return enabled ? __('On', 'blakol-configurator') : null;
}

/**
 * Build the field source options for a condition dropdown, each labelled
 * `Step title — Field label` so fields with the same name in different steps
 * can be told apart. Without a step, or with an untitled step, only the field
 * label shows. The option `value` stays the field `key`.
 *
 * Exported so every condition editor (field panel, step skip rule, flow
 * arrow rule) labels field sources the same way.
 *
 * @param fields Eligible source fields, already filtered by the caller.
 * @param steps  The FORM's steps, for the owning-step title prefix.
 * @return One `{ value, label }` per field.
 */
export function buildFieldSources(
	fields: FieldDraft[],
	steps: StepDraft[]
): SourceOption[] {
	const stepTitle = new Map<string, string>();
	steps.forEach((s) => {
		const title = (s.title || s.navLabel || '').trim();
		if (title) {
			stepTitle.set(s.localId, title);
		}
	});
	return fields.map((f) => {
		const fieldLabel = f.label || f.key;
		const owner = f.stepId ? stepTitle.get(f.stepId) : undefined;
		return {
			value: f.key,
			label: owner
				? sprintf(
						/* translators: 1: step title, 2: field label */
						__('%1$s — %2$s', 'blakol-configurator'),
						owner,
						fieldLabel
					)
				: fieldLabel,
		};
	});
}

/** Operators for the free single-rule editor. */
export function freeOperatorOptions(): SourceOption[] {
	return [
		{ value: 'equals', label: __('equals', 'blakol-configurator') },
		{
			value: 'not_equals',
			label: __('does not equal', 'blakol-configurator'),
		},
		{ value: 'contains', label: __('contains', 'blakol-configurator') },
		{ value: 'is_empty', label: __('is empty', 'blakol-configurator') },
		{
			value: 'is_not_empty',
			label: __('is not empty', 'blakol-configurator'),
		},
	];
}

// Whether this node is a single rule rather than a group. (A line comment,
// to satisfy jsdoc/require-param on the type-guard parameter.)
export function isLeaf(n: FieldConditionNode | null): n is FieldCondition {
	return !!n && 'operator' in n;
}

export function ConditionsSection({
	field,
	onPatch,
}: ConditionsSectionProps): JSX.Element {
	const { allVisible, steps } = useSelect((select) => {
		const s = select(STORE_NAME) as unknown as {
			getVisibleFields: () => FieldDraft[];
			getVisibleSteps: () => StepDraft[];
		};
		return {
			allVisible: s.getVisibleFields(),
			steps: s.getVisibleSteps(),
		};
	}, []);

	// Possible source fields: those before this one (`earlierFields()`, the
	// same order the check on Save uses) that collect a value.
	const sourceFields = earlierFields(allVisible, field).filter(
		(f) =>
			f.type !== 'html' &&
			f.type !== 'separator' &&
			!fieldTypeTraits(f.type).valueless
	);

	// A rule whose field is not in that list: say why (it moved below, it is
	// this field, or it is gone).
	const unlistedSource = (key: string) =>
		describeSourceProblem(allVisible, steps, field, key);

	const fieldSourceOptions: SourceOption[] = buildFieldSources(
		sourceFields,
		steps
	);

	// Choice options for a source key, else null (free text).
	const optionsForSource = (key: string): SourceOption[] | null => {
		const sf = allVisible.find((f) => f.key === key);
		if (
			!sf ||
			!(
				CHOICE_TYPES.includes(sf.type) ||
				!!fieldTypeTraits(sf.type).choice
			)
		) {
			return null;
		}
		return normalizeOptionRows(
			(sf.config as { options?: unknown }).options
		).map((o) => ({ value: o.value, label: o.label || o.value }));
	};

	const cond = isLeaf(field.conditions) ? field.conditions : null;
	const enabled = cond !== null;

	const fieldOptions = fieldSourceOptions.slice();
	let problem: SourceProblemText | null = null;
	if (cond && cond.field && !sourceFields.some((f) => f.key === cond.field)) {
		// Explain why the field is not a valid source.
		problem = unlistedSource(cond.field);
		fieldOptions.unshift({
			value: cond.field,
			label: problem
				? problem.label
				: sprintf(
						/* translators: %s: the field key the rule points at. */
						__(
							'%s — field not in this FORM',
							'blakol-configurator'
						),
						cond.field
					),
		});
	}

	const setCond = (next: Partial<FieldCondition>): void => {
		const base: FieldCondition = cond ?? {
			field: sourceFields[0] ? sourceFields[0].key : '',
			operator: 'equals',
			value: '',
		};
		onPatch({ conditions: { ...base, ...next } });
	};

	const toggle = (on: boolean): void => {
		if (!on) {
			onPatch({ conditions: null });
			return;
		}
		onPatch({
			conditions: {
				field: sourceFields[0] ? sourceFields[0].key : '',
				operator: 'equals',
				value: '',
			},
		});
	};

	const choiceOpts = cond ? optionsForSource(cond.field) : null;
	const needsValue =
		cond !== null && !NO_VALUE_OPERATORS.includes(cond.operator);

	return (
		<SectionPanel
			title={__('Conditional logic', 'blakol-configurator')}
			badge={conditionsBadge(enabled)}
			className="blakol-cfw-conditions"
		>
			{sourceFields.length === 0 && !enabled && (
				<p className="blakol-cfw-conditions__hint">
					{__(
						'Add a field above this one to use it as a show/hide condition.',
						'blakol-configurator'
					)}
				</p>
			)}

			<ToggleControl
				label={toggleLabel()}
				checked={enabled}
				disabled={!enabled && sourceFields.length === 0}
				onChange={toggle}
				help={toggleHelp()}
				__nextHasNoMarginBottom
			/>

			{enabled && cond !== null && (
				<div className="blakol-cfw-conditions__rule">
					<SelectControl
						label={__('Field', 'blakol-configurator')}
						value={cond.field}
						options={
							fieldOptions.length
								? fieldOptions
								: [
										{
											value: '',
											label: __(
												'— none —',
												'blakol-configurator'
											),
										},
									]
						}
						onChange={(v: string) =>
							setCond({ field: v, value: '' })
						}
						__next40pxDefaultSize
						__nextHasNoMarginBottom
					/>
					<SelectControl
						label={__('Condition', 'blakol-configurator')}
						value={cond.operator}
						options={freeOperatorOptions()}
						onChange={(v: string) =>
							setCond({
								operator: v as FieldCondition['operator'],
							})
						}
						__next40pxDefaultSize
						__nextHasNoMarginBottom
					/>
					{needsValue && choiceOpts && (
						<SelectControl
							label={__('Value', 'blakol-configurator')}
							value={cond.value}
							options={[
								{
									value: '',
									label: __(
										'— select —',
										'blakol-configurator'
									),
								},
								...choiceOpts,
							]}
							onChange={(v: string) => setCond({ value: v })}
							__next40pxDefaultSize
							__nextHasNoMarginBottom
						/>
					)}
					{needsValue && !choiceOpts && (
						<TextControl
							label={__('Value', 'blakol-configurator')}
							value={cond.value}
							onChange={(v: string) => setCond({ value: v })}
							__next40pxDefaultSize
							__nextHasNoMarginBottom
						/>
					)}
				</div>
			)}
			{enabled && problem && (
				<p className="blakol-cfw-conditions__problem" role="alert">
					{problem.help}
				</p>
			)}
		</SectionPanel>
	);
}

export default ConditionsSection;
