/**
 * A responsive width: separate desktop and mobile widths from a fixed set
 * (100, 75, 50, 33, 25 %), applied on the storefront through the
 * `blakol-cfw-col` classes. The key is `layout_width`, because some field
 * types use `config.width` for their own size. Read here so
 * the options editor keeps a stored width through its edits.
 */

/**
 * The allowed widths. Matches PHP `WidthSanitizer::TOKENS` and `WIDTH_TOKENS`
 * in the storefront's `fields/optionExtras.js`.
 */
export const WIDTH_TOKENS = ['100', '75', '50', '33', '25'] as const;

/** One width value: a percentage token string. Default `'100'` (full). */
export type WidthToken = (typeof WIDTH_TOKENS)[number];

/** A responsive width: separate mobile + desktop tokens. */
export interface LayoutWidth {
	mobile: WidthToken;
	desktop: WidthToken;
}

/**
 * Coerce an arbitrary value to a known token, defaulting to `'100'`.
 *
 * @param value Raw stored/selected value.
 * @return A valid width token.
 */
export function coerceToken(value: unknown): WidthToken {
	const s = String(value);
	return (WIDTH_TOKENS as readonly string[]).includes(s)
		? (s as WidthToken)
		: '100';
}

/**
 * Normalize a raw `layout_width` value into a {@link LayoutWidth}, or
 * `undefined` when it is absent or full width on both, so the default is
 * never stored.
 *
 * @param raw Raw `config.layout_width` / `option.layout_width` value.
 * @return The normalised width, or undefined for the default.
 */
export function normalizeWidth(raw: unknown): LayoutWidth | undefined {
	if (!raw || typeof raw !== 'object') {
		return undefined;
	}
	const obj = raw as { mobile?: unknown; desktop?: unknown };
	const mobile = coerceToken(obj.mobile);
	const desktop = coerceToken(obj.desktop);
	if ('100' === mobile && '100' === desktop) {
		return undefined;
	}
	return { mobile, desktop };
}
