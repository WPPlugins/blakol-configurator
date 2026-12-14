/**
 * Upload-on-select for the file fields.
 *
 * The `file` field, and any other upload field type, calls
 * {@link attachUploader}. On change or drop it posts the files to
 * `POST {restBase}/forms/{id}/upload`, shows a busy status, keeps the field
 * value (a URL for single, an array of URLs for multiple) and renders a list
 * of files the shopper can remove.
 *
 * The server checks every file and takes the folder and limits from the
 * saved field config; the type, size and count checks here are only hints.
 * Errors go through the `blakol-cfw:form:error` notifications, keyed to the
 * field so the shopper is taken to it.
 *
 * The list is styled through classes only, with no inline styles, so themes
 * can restyle it.
 */

import { Events, dispatch } from '../EventBus';
import { displayFileName } from './fileName';
import { label } from '../labels';

/**
 * Read the upload REST settings from `window.blakolCfwBoot.upload`, present
 * whenever a FORM on the page has a file field, or on the cart page, which
 * has no page boot, from the edit window's `window.blakolCfwCartEdit.upload`.
 * The nonce also works for logged-out shoppers.
 *
 * @return {{ restBase: string, nonce: string }} REST base + `wp_rest` nonce (empty when absent).
 */
function uploadConfig() {
	const u = [window.blakolCfwBoot, window.blakolCfwCartEdit]
		.map((data) => data && data.upload)
		.find((block) => block && typeof block === 'object');
	return {
		restBase: u && typeof u.restBase === 'string' ? u.restBase : '',
		nonce: u && typeof u.nonce === 'string' ? u.nonce : '',
	};
}

/**
 * Report an upload error through the form error notifications, keyed to this
 * field so the popup can scroll to it.
 *
 * @param {import('../Form').default} form     Owning Form.
 * @param {string}                    fieldKey Field key.
 * @param {string}                    message  Message to show.
 */
function reportError(form, fieldKey, message) {
	dispatch(Events.FORM_ERROR, {
		formId: form.formId,
		errors: [{ fieldKey, message }],
	});
}

/**
 * Lowercase extension of a filename (no dot), '' when none.
 *
 * @param {string} name Filename.
 * @return {string} Extension.
 */
function extOf(name) {
	return (String(name).split('.').pop() || '').toLowerCase();
}

/**
 * POST the chosen files to the upload endpoint and return the stored
 * `[{ url, name }]`. Rejects with a message for the shopper, the server's
 * own when it sent one.
 *
 * @param {import('../Form').default} form     Owning Form (supplies the FORM id).
 * @param {string}                    fieldKey Field key resolved server-side.
 * @param {File[]}                    files    Files to send.
 * @return {Promise<Array<{url:string,name:string}>>} Stored file descriptors.
 */
async function postUpload(form, fieldKey, files) {
	const cfg = uploadConfig();
	if (!cfg.restBase) {
		throw new Error(
			label(
				'upload_failed',
				'The upload could not be completed. Please try again.'
			)
		);
	}

	const fd = new FormData();
	fd.append('field_key', fieldKey);
	files.forEach((file) => fd.append('files[]', file));

	const res = await fetch(`${cfg.restBase}/forms/${form.formId}/upload`, {
		method: 'POST',
		headers: cfg.nonce ? { 'X-WP-Nonce': cfg.nonce } : {},
		body: fd,
		credentials: 'same-origin',
	});

	const data = await res.json().catch(() => null);
	if (!res.ok || !data || !Array.isArray(data.files)) {
		const msg =
			data && typeof data.message === 'string' && data.message
				? data.message
				: label(
						'upload_failed',
						'The upload could not be completed. Please try again.'
					);
		throw new Error(msg);
	}
	return data.files;
}

/**
 * Rebuild the file list from a stored value (a URL, or a list of them).
 *
 * Only the URL is stored, so the name is derived with the same rule the cart
 * uses.
 *
 * @param {unknown} value The Form's current value for this field.
 * @return {Array<{url:string,name:string}>} Items to show.
 */
function existingItems(value) {
	const urls = Array.isArray(value) ? value : [value];
	return urls
		.filter((u) => typeof u === 'string' && u !== '')
		.map((url) => ({ url, name: displayFileName(url) }));
}

/**
 * Wire upload-on-select onto a file input. Call once per input.
 *
 * @param {Object}                    opts                        Uploader options.
 * @param {HTMLInputElement}          opts.input                  The file `<input>`.
 * @param {HTMLElement}               opts.listEl                 Container for the file list.
 * @param {HTMLElement}               opts.statusEl               Element for the busy/status text.
 * @param {import('../Form').default} opts.form                   Owning Form.
 * @param {Object}                    opts.field                  Compiled field payload.
 * @param {boolean}                   [opts.multiple]             Whether multiple files are allowed.
 * @param {number}                    [opts.maxFiles]             Max accepted count (>= 1).
 * @param {string[]}                  [opts.allowed]              Allowed extensions (lowercase), checked here as a hint.
 * @param {number}                    [opts.maxBytes]             Per-file size limit in bytes, checked here as a hint.
 * @param {number}                    [opts.maxTotalBytes]        Limit for all files together (0 = none), checked here as a hint.
 * @param {() => string}              [opts.tooLargeTotalMessage] Message for going over the total limit.
 * @param {() => string}              opts.badTypeMessage         Message for a rejected extension.
 * @param {() => string}              opts.tooLargeMessage        Message for an oversize file.
 * @param {(count: number) => void}   [opts.onItems]              Called with the number of attached files at the start and after every change.
 * @return {{ append: (files: File[]) => void }} Handle; the drop zone calls `append`.
 */
export function attachUploader(opts) {
	const {
		input,
		listEl,
		statusEl,
		form,
		field,
		multiple = false,
		maxFiles = 1,
		allowed = [],
		maxBytes = 0,
		maxTotalBytes = 0,
		tooLargeTotalMessage,
		badTypeMessage,
		tooLargeMessage,
		onItems,
	} = opts;

	const fieldKey = field.key;

	/**
	 * @type {Array<{url:string,name:string,size?:number}>} Uploaded + kept items.
	 * `size` (bytes) is known only for files sent from this page; the server
	 * counts restored files at add to cart.
	 *
	 * Seeded from the Form's current value, so a restored configuration (cart
	 * Edit, a shared link, a saved draft) shows its attached files.
	 */
	let items = existingItems(form.getValue(fieldKey));

	/** Push the current items into the Form value (array for multiple, string for single). */
	function syncValue() {
		if (multiple) {
			form.setValue(
				fieldKey,
				items.map((it) => it.url)
			);
		} else {
			form.setValue(fieldKey, items.length ? items[0].url : '');
		}
	}

	/** Repaint the file list from `items`, wiring each remove button. */
	function renderList() {
		listEl.textContent = '';
		items.forEach((it, index) => {
			const li = document.createElement('li');
			li.className = 'blakol-cfw-form__file';

			const name = document.createElement('span');
			name.className = 'blakol-cfw-form__file-name';
			name.textContent = it.name || it.url;
			li.appendChild(name);

			const remove = document.createElement('button');
			remove.type = 'button';
			remove.className = 'blakol-cfw-form__file-remove';
			remove.setAttribute(
				'aria-label',
				label('remove_file', 'Remove file')
			);
			remove.textContent = '×';
			remove.addEventListener('click', () => {
				items.splice(index, 1);
				renderList();
				syncValue();
			});
			li.appendChild(remove);

			listEl.appendChild(li);
		});
		if (onItems) {
			onItems(items.length);
		}
	}

	/**
	 * Set the busy/status line.
	 *
	 * @param {string} text Status text ('' clears it).
	 */
	function setStatus(text) {
		if (statusEl) {
			statusEl.textContent = text || '';
		}
	}

	/**
	 * Pre-check, upload, and add the result to `items`.
	 *
	 * @param {File[]} chosen Files chosen this interaction.
	 * @return {Promise<void>}
	 */
	async function handle(chosen) {
		if (chosen.length === 0) {
			return;
		}

		// Hints only; the server checks every file again.
		if (
			allowed.length &&
			chosen.some((f) => !allowed.includes(extOf(f.name)))
		) {
			reportError(form, fieldKey, badTypeMessage());
			return;
		}
		if (maxBytes && chosen.some((f) => f.size > maxBytes)) {
			reportError(form, fieldKey, tooLargeMessage());
			return;
		}

		// Count check (the server enforces the real limit). Single replaces;
		// multiple adds to the files already there.
		const kept = multiple ? items.length : 0;

		// Total size of the attached files plus this pick. A hint only; the
		// server counts the real files.
		if (maxTotalBytes && multiple) {
			const sum = (list) =>
				list.reduce((n, f) => n + (Number(f && f.size) || 0), 0);
			if (sum(items) + sum(chosen) > maxTotalBytes) {
				reportError(form, fieldKey, tooLargeTotalMessage());
				return;
			}
		}
		if (kept + chosen.length > maxFiles) {
			reportError(
				form,
				fieldKey,
				label(
					'file_too_many',
					'You can upload at most %s files.'
				).replace('%s', String(maxFiles))
			);
			return;
		}

		input.disabled = true;
		setStatus(label('uploading', 'Uploading…'));
		try {
			const stored = await postUpload(form, fieldKey, chosen);
			// The server answers in the order the files were sent.
			const mapped = stored.map((s, i) => ({
				url: String((s && s.url) || ''),
				name: String((s && s.name) || ''),
				size: chosen[i] ? Number(chosen[i].size) || 0 : 0,
			}));
			items = multiple ? items.concat(mapped) : mapped.slice(0, 1);
			renderList();
			syncValue();
			setStatus('');
		} catch (err) {
			setStatus('');
			reportError(
				form,
				fieldKey,
				err && err.message
					? err.message
					: label(
							'upload_failed',
							'The upload could not be completed. Please try again.'
						)
			);
		} finally {
			input.disabled = false;
		}
	}

	// Show the files the value already holds.
	if (items.length > 0) {
		renderList();
	} else if (onItems) {
		onItems(0);
	}

	input.addEventListener('change', () => {
		const chosen = input.files ? Array.from(input.files) : [];
		// Clear the input so the same file can be picked again after a
		// remove; a file input does not fire `change` for an identical value.
		input.value = '';
		handle(chosen);
	});

	return {
		/**
		 * Add files from outside the input (the drop zone).
		 *
		 * @param {File[]} files Dropped files.
		 */
		append(files) {
			handle(Array.isArray(files) ? files : []);
		},
	};
}
