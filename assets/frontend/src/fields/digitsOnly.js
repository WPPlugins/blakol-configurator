/**
 * "Digits only" for a text box (`config.digits_only`).
 *
 * For order numbers, codes and IDs: digits that are not a quantity. Unlike
 * the Number field, it has no spin arrows, keeps leading zeros and rejects
 * "e", "-" and ".", while phones still show the number keypad.
 *
 * Matches `TextField::only_digits()` on the server; both are tested against
 * `tools/unit-tests/text-digits-vectors.json`. Kept small because it is part
 * of the core bundle.
 */

/**
 * Keep the digits 0–9 of a value and drop everything else. ASCII digits
 * only, as on the server (`\D` without the `u` flag), so a full-width "１" is
 * dropped, not converted. `undefined` and `null` give ''.
 *
 * @param {*} value Raw value.
 * @return {string} The digits, in order.
 */
export const onlyDigits = (value) => String(value).replace(/\D/g, '');

/**
 * Set a text input to take digits only: the number keypad on phones, the
 * browser's pattern check, and each keystroke or paste cleaned at once (a
 * paste of "#12 34" becomes "1234"), with the caret kept after the same
 * digits.
 *
 * Call it before the renderer adds its own `input` listener, so the FORM
 * stores the cleaned value.
 *
 * The caret moves back by the number of characters dropped. Those were just
 * typed or pasted, so they sit before the caret. A negative result puts the
 * caret at the end, which is harmless.
 *
 * @param {HTMLInputElement} input The text input.
 */
export function applyDigitsOnly(input) {
	input.setAttribute('inputmode', 'numeric');
	input.setAttribute('pattern', '[0-9]*');
	input.addEventListener('input', () => {
		const raw = input.value;
		const clean = onlyDigits(raw);
		if (clean !== raw) {
			const caret = input.selectionStart - raw.length + clean.length;
			input.value = clean;
			input.setSelectionRange(caret, caret);
		}
	});
}
