/**
 * Shared options normalisation for the choice field handlers.
 *
 * Matches the PHP `Blakol\Configurator\FieldTypes\Concerns\HasOptions` trait
 * and accepts the same three input shapes, so both sides produce the same
 * option list. Used by the `select`, `radio` and `checkbox_group` handlers.
 * Keep the two in sync.
 */

/**
 * Normalise `config.options` into `[ { value, label } ]`.
 *
 * Tolerated shapes:
 *   1. `[ { value, label }, ... ]`  — canonical
 *   2. `[ 'a', 'b' ]`               — values double as labels
 *
 * The PHP associative shape `{ a: 'A' }` arrives as a JSON object and is
 * accepted too.
 *
 * @param {unknown} raw Raw config value.
 * @return {Array<{ value: string, label: string }>} Normalised list.
 */
export function normalizeOptions(raw) {
	const out = [];

	if (Array.isArray(raw)) {
		raw.forEach((option) => {
			if (option && typeof option === 'object' && 'value' in option) {
				const row = {
					value: String(option.value),
					label:
						'label' in option && option.label !== undefined
							? String(option.label)
							: String(option.value),
				};
				// Keep the display-only extras (`description` and
				// `layout_width`) for the choice handlers. PHP
				// `normalize_options` returns value and label only.
				if (
					typeof option.description === 'string' &&
					option.description !== ''
				) {
					row.description = option.description;
				}
				if (
					option.layout_width &&
					typeof option.layout_width === 'object'
				) {
					row.layout_width = option.layout_width;
				}
				out.push(row);
				return;
			}
			if (typeof option === 'string' || typeof option === 'number') {
				out.push({
					value: String(option),
					label: String(option),
				});
			}
		});
		return out;
	}

	// Flat assoc object `{ value: label }`.
	if (raw && typeof raw === 'object') {
		Object.keys(raw).forEach((key) => {
			out.push({ value: String(key), label: String(raw[key]) });
		});
	}

	return out;
}

/**
 * Just the allowed value strings.
 *
 * @param {unknown} raw Raw config value.
 * @return {string[]} Allowed values.
 */
export function optionValues(raw) {
	return normalizeOptions(raw).map((o) => o.value);
}
