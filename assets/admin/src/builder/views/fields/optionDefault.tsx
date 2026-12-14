/**
 * The preselected-default marker and helpers shared by `OptionsEditor` and
 * `AdvancedSwatchesOptionsEditor`.
 *
 * The default lives in `config.default`: one option value for single-choice
 * fields, an array of values for multi-choice ones. The storefront uses it as
 * the field's initial value. Renaming or removing an option updates the
 * default through these helpers.
 */

import { Button, CheckboxControl } from '@wordpress/components';
import { __ } from '@wordpress/i18n';

/** The stored shape of `config.default` for a choice field. */
export type DefaultValue = string | string[];

/**
 * Coerce a raw `config.default` into an array for multi-select or a string
 * for single-select. Anything unexpected becomes empty.
 *
 * @param raw      The raw `config.default` value.
 * @param multiple Whether the field allows multiple selections.
 */
export function normalizeDefault(
	raw: unknown,
	multiple: boolean
): DefaultValue {
	if (multiple) {
		if (Array.isArray(raw)) {
			return raw.filter((v) => typeof v === 'string') as string[];
		}
		return typeof raw === 'string' && raw !== '' ? [raw] : [];
	}
	if (Array.isArray(raw)) {
		const first = raw.find((v) => typeof v === 'string');
		return typeof first === 'string' ? first : '';
	}
	return typeof raw === 'string' ? raw : '';
}

/**
 * Whether a given option value is currently the (or a) default.
 *
 * @param def   Current default value.
 * @param value Option value to test.
 */
export function isDefaultSelected(def: DefaultValue, value: string): boolean {
	return Array.isArray(def) ? def.includes(value) : def === value;
}

/**
 * Toggle an option's default state. Single-choice replaces the default
 * (or clears it when the same option is toggled off); multi-choice adds
 * or removes the value from the set.
 *
 * @param def      Current default value.
 * @param value    Option value being toggled.
 * @param multiple Whether the field allows multiple selections.
 */
export function toggleDefault(
	def: DefaultValue,
	value: string,
	multiple: boolean
): DefaultValue {
	if (multiple) {
		let arr: string[] = [];
		if (Array.isArray(def)) {
			arr = def;
		} else if (def) {
			arr = [def];
		}
		return arr.includes(value)
			? arr.filter((v) => v !== value)
			: [...arr, value];
	}
	const cur = Array.isArray(def) ? (def[0] ?? '') : def;
	return cur === value ? '' : value;
}

/**
 * Re-point the default when an option's value is renamed.
 *
 * @param def    Current default value.
 * @param oldVal The value being renamed from.
 * @param newVal The value being renamed to.
 */
export function rekeyDefault(
	def: DefaultValue,
	oldVal: string,
	newVal: string
): DefaultValue {
	if (Array.isArray(def)) {
		return def.map((v) => (v === oldVal ? newVal : v));
	}
	return def === oldVal ? newVal : def;
}

/**
 * Drop a removed option's value from the default.
 *
 * @param def     Current default value.
 * @param removed The value being removed.
 */
export function pruneDefault(def: DefaultValue, removed: string): DefaultValue {
	if (Array.isArray(def)) {
		return def.filter((v) => v !== removed);
	}
	return def === removed ? '' : def;
}

interface DefaultMarkerProps {
	/** Whether this option is currently a default. */
	selected: boolean;
	/** Whether the field allows multiple defaults (checkbox vs radio look). */
	multiple: boolean;
	/** Toggle this option's default state. */
	onToggle: () => void;
}

/**
 * The per-option "Default" control: a checkbox on multi-select fields, a
 * toggle button on single-select ones (press again to clear).
 * @param root0
 * @param root0.selected
 * @param root0.multiple
 * @param root0.onToggle
 */
export function DefaultMarker({
	selected,
	multiple,
	onToggle,
}: DefaultMarkerProps): JSX.Element {
	if (multiple) {
		return (
			<CheckboxControl
				className="blakol-cfw-options__default"
				label={__('Default', 'blakol-configurator')}
				checked={selected}
				onChange={onToggle}
				__nextHasNoMarginBottom
			/>
		);
	}
	return (
		<Button
			className="blakol-cfw-options__default"
			size="small"
			variant={selected ? 'primary' : 'secondary'}
			isPressed={selected}
			aria-pressed={selected}
			onClick={onToggle}
		>
			{__('Default', 'blakol-configurator')}
		</Button>
	);
}
