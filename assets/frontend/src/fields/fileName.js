/**
 * The name to show a shopper for a stored upload.
 *
 * Matches PHP `FileUploadField::display_name()`. Uploads are stored as
 * `<uuid>-<original-name>.<ext>`; the uuid makes the name unguessable and
 * unique, and the original name is what the shopper recognizes. Both sides
 * strip the same prefix, so the product page, summaries and the cart show
 * the same name.
 *
 * A stored name with no `-` after the uuid does not match and is returned
 * unchanged.
 */

const STORAGE_PREFIX =
	/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-/i;

/**
 * @param {unknown} value A stored file URL.
 * @return {string} The display filename, or '' when there is no value.
 */
export function displayFileName(value) {
	const url = value === undefined || value === null ? '' : String(value);
	if (url === '') {
		return '';
	}
	// Drop any query or fragment (such as `?ver=`) before taking the last
	// path segment.
	const path = url.split(/[?#]/)[0];
	const base = path.slice(path.lastIndexOf('/') + 1);
	return base.replace(STORAGE_PREFIX, '');
}
