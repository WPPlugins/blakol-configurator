/**
 * Interactive renderer for the `file` field type (basic image upload).
 *
 * Mirrors `src/FieldTypes/Free/FileUploadField.php`. On select, the image
 * uploads to `POST /forms/{id}/upload` through {@link attachUploader}, and its
 * URL becomes the field value. One file only. Type and size checks here are
 * hints; the server checks again.
 */

import { register } from './registry';
import { appendHelp, buildShell } from './shell';
import { label } from '../labels';
import { attachUploader } from './uploadClient';

const ALLOWED_EXT = ['jpg', 'jpeg', 'png', 'gif', 'webp'];

/**
 * The largest image this field takes, in bytes: the site's upload limit, sent
 * as `config.max_bytes` (from `FileUploadField::max_bytes()`). Returns 0 when
 * missing, which skips the check here; the server checks every upload.
 *
 * @param {Object} field Field payload.
 * @return {number} Bytes, or 0.
 */
export function maxBytesOf(field) {
	const c =
		field && field.config && typeof field.config === 'object'
			? field.config
			: {};
	const n = Number(c.max_bytes);
	return Number.isFinite(n) && n > 0 ? n : 0;
}

/**
 * A size the way WordPress writes it in the server's message: "64 MB",
 * "1.5 MB", "512 KB".
 *
 * @param {number} bytes Bytes.
 * @return {string} The size as text.
 */
export function sizeText(bytes) {
	if (bytes >= 1048576) {
		return `${Math.round((bytes / 1048576) * 10) / 10} MB`;
	}
	return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

register('file', (field, form, container) => {
	const { wrapper, inputId, helpId, inputSlot } = buildShell(field, form);
	const maxBytes = maxBytesOf(field);

	const input = document.createElement('input');
	input.type = 'file';
	input.id = inputId;
	input.className = 'blakol-cfw-form__input blakol-cfw-form__input--file';
	input.name = `blakol_cfw_file_${field.key}`;
	input.accept = `.${ALLOWED_EXT.join(',.')},image/*`;
	// No `required` here: the value lives in Form state and the input is
	// cleared after each pick, so `Form.validate()` checks the stored URL.
	if (helpId) {
		input.setAttribute('aria-describedby', helpId);
	}

	// A label replaces the browser's button, since the emptied input would
	// say "No file chosen" next to an attached picture. The input stays
	// visually hidden but reachable with Tab; the label opens it and shows
	// whether a picture is attached.
	const button = document.createElement('label');
	button.className = 'blakol-cfw-form__file-button';
	button.htmlFor = inputId;

	const status = document.createElement('p');
	status.className = 'blakol-cfw-form__file-note';
	status.setAttribute('aria-live', 'polite');

	const list = document.createElement('ul');
	list.className = 'blakol-cfw-form__files';

	attachUploader({
		onItems: (count) => {
			button.textContent =
				count > 0
					? label('choose_another_image', 'Choose another image')
					: label('choose_image', 'Choose an image');
		},
		input,
		listEl: list,
		statusEl: status,
		form,
		field,
		multiple: false,
		maxFiles: 1,
		allowed: ALLOWED_EXT,
		maxBytes,
		badTypeMessage: () =>
			label(
				'file_bad_extension',
				'Only JPG, PNG, GIF, or WebP images are allowed.'
			),
		tooLargeMessage: () =>
			label(
				'file_too_large_image',
				'The image must be %s or smaller.'
			).replace('%s', sizeText(maxBytes)),
	});

	inputSlot.appendChild(input);
	inputSlot.appendChild(button);
	inputSlot.appendChild(status);
	inputSlot.appendChild(list);
	appendHelp(wrapper, field, helpId);
	container.appendChild(wrapper);
});
