/**
 * Clean a custom class string token by token with the same `[A-Za-z0-9_-]`
 * rule as PHP `sanitize_html_class()`, so the JS and server renders emit the
 * same classes. Used by the layout fields (separator, section, summary). Not
 * a security measure: the result is set through `className`, never as HTML.
 *
 * @param {unknown} raw Raw class string (non-strings → '').
 * @return {string} Space-joined sanitised class tokens.
 */
export function sanitizeClassList(raw) {
	if (typeof raw !== 'string') {
		return '';
	}
	return raw
		.split(/\s+/)
		.map((token) => token.replace(/[^A-Za-z0-9_-]/g, ''))
		.filter(Boolean)
		.join(' ');
}

export default sanitizeClassList;
