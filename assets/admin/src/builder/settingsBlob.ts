/**
 * Reads a FORM's `settings` as a plain object.
 *
 * PHP encodes an empty associative array as `[]`, so a new FORM arrives with
 * `"settings": []`. A dirty check comparing a spread copy (`"{}"`) with that
 * value (`"[]"`) would report unsaved changes on an untouched FORM, so
 * normalise both sides of such a comparison and the seeded working copy.
 */

/**
 * Coerce a stored settings blob into a plain object.
 *
 * @param value The `settings` value straight off a FORM payload.
 * @return The blob as an object; `{}` for an empty array, null, or anything
 *         else that is not a plain object.
 */
export function asSettingsObject(value: unknown): Record<string, unknown> {
	if (!value || typeof value !== 'object' || Array.isArray(value)) {
		return {};
	}
	return value as Record<string, unknown>;
}
