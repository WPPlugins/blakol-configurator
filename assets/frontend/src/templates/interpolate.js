/**
 * A small `{{placeholder}}` engine for the frontend templates.
 *
 * Replaces `{{key}}` and `{{a.b.c}}` tokens with HTML-escaped values from a
 * possibly nested data map. An unknown key becomes `''`. The template itself
 * is trusted (it comes from the plugin or the theme); the data is not.
 *
 * It has no dependencies and does not touch the DOM.
 */

/**
 * Matches `{{ key }}` and `{{a.b}}`: word characters and dots, with optional
 * inner spaces. The token must contain a letter, so a typo such as `{{_}}` or
 * `{{123}}` stays visible in the output instead of disappearing.
 */
const TOKEN = /\{\{\s*([\w.]*[a-zA-Z][\w.]*)\s*\}\}/g;

/**
 * HTML-escape a value for safe text/attribute interpolation.
 *
 * @param {*} value Any value (coerced to string).
 * @return {string} The escaped string.
 */
export function escapeHtml(value) {
	return String(value)
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#39;');
}

/**
 * Read a dot-path (`a.b.c`) out of a nested data map. Returns `undefined`
 * when any segment is missing or a non-object is traversed.
 *
 * @param {Object} data Nested data map.
 * @param {string} path Dot-separated key path.
 * @return {*} The value, or undefined.
 */
function readPath(data, path) {
	let cursor = data;
	const segments = path.split('.');
	for (let i = 0; i < segments.length; i++) {
		if (cursor === null || typeof cursor !== 'object') {
			return undefined;
		}
		cursor = cursor[segments[i]];
	}
	return cursor;
}

/**
 * Interpolate `{{token}}` placeholders in `template` from `data`.
 *
 * Runs in a single pass, so a data value that contains `{{x}}` is inserted
 * as text and never interpolated again.
 *
 * @param {string} template Raw template string (with `{{tokens}}`).
 * @param {Object} data     Flat or nested data map.
 * @return {string} The interpolated, HTML-escaped string.
 */
export function interpolate(template, data) {
	if (typeof template !== 'string') {
		return '';
	}
	const map = data && typeof data === 'object' ? data : {};
	return template.replace(TOKEN, (match, key) => {
		const value = readPath(map, key);
		if (value === undefined || value === null) {
			return '';
		}
		return escapeHtml(value);
	});
}

export default interpolate;
