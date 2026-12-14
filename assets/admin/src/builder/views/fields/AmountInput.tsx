/**
 * A number input for prices that can be typed, negative values included.
 *
 * A number input reports a half-typed value such as a lone "-" as an empty
 * string, so committing on every keystroke would overwrite the minus with 0.
 * This keeps the typed text in local state and commits only complete
 * numbers. `min`, when set, applies to typing and the arrows alike. An
 * empty or half-typed box commits 0 (or `min`, if higher) on blur.
 */

import { TextControl } from '@wordpress/components';
import { useEffect, useState } from '@wordpress/element';

interface AmountInputProps {
	/** Visible label (also the accessible name). */
	label: string;
	/** The stored amount. */
	value: number;
	/** Receives every complete number the author types. */
	onChange: (next: number) => void;
	/** Lowest allowed amount, for keyboard and arrows alike. */
	min?: number;
	/** Help line under the input. */
	help?: string;
	/** Keep the label for screen readers only (grid cells). */
	hideLabelFromVision?: boolean;
}

/**
 * The number a typed string means, or null while it is not a number yet
 * ("", "-", or anything else a number input reports as empty).
 *
 * @param text What the input holds.
 * @return The number, or null.
 */
function parseAmount(text: string): number | null {
	if (text.trim() === '') {
		return null;
	}
	const n = Number(text);
	return Number.isFinite(n) ? n : null;
}

// A line comment, not a docblock: jsdoc/require-param cannot be satisfied
// for a destructured props object.
export function AmountInput({
	label,
	value,
	onChange,
	min,
	help,
	hideLabelFromVision,
}: AmountInputProps): JSX.Element {
	const [text, setText] = useState<string>(String(value));

	// Follow the stored amount when it changes from outside, but keep the
	// author's own spelling ("0.50", "1e2") while it still means that amount.
	useEffect(() => {
		setText((current) =>
			parseAmount(current) === value ? current : String(value)
		);
	}, [value]);

	const commit = (next: number): void => {
		if (next !== value) {
			onChange(next);
		}
	};

	return (
		<TextControl
			type="number"
			label={label}
			hideLabelFromVision={hideLabelFromVision}
			value={text}
			min={min}
			onChange={(v: string) => {
				const n = parseAmount(v);
				if (n === null) {
					// Half-typed: keep it in the box, commit nothing yet.
					setText(v);
					return;
				}
				if (min !== undefined && n < min) {
					setText(String(min));
					commit(min);
					return;
				}
				setText(v);
				commit(n);
			}}
			onBlur={() => {
				if (parseAmount(text) === null) {
					const floor = min !== undefined ? Math.max(min, 0) : 0;
					setText(String(floor));
					commit(floor);
				}
			}}
			help={help}
			__next40pxDefaultSize
			__nextHasNoMarginBottom
		/>
	);
}

export default AmountInput;
