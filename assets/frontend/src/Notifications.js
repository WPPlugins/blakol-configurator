/**
 * Frontend notices. Listens for `blakol-cfw:form:error`, shows a popup and
 * marks the fields that failed validation.
 *
 * Mode `auto` closes after three seconds or on a click outside; mode `manual`
 * stays until the close button is pressed, for longer messages. Styles live in
 * `notice.css`. Third parties call `window.blakolCfw.notify(message, options)`.
 */

import { Events, off, on } from './EventBus';
import { label } from './labels';

/**
 * Auto-close delay for mode 'auto'. Must match the ring animation in
 * `notice.css` (`blakol-cfw-notice-countdown`, 3s).
 */
const AUTO_CLOSE_MS = 3000;

/** The single notice on screen (only one shows at a time). */
let current = null;

/**
 * Show a notification popup over the page. A new notice replaces the old one.
 *
 * @param {Object}          opts
 * @param {string}          opts.message   The plain-text message.
 * @param {'auto'|'manual'} [opts.mode]    Defaults to `'auto'`.
 * @param {Function}        [opts.onClose] Called once, after the notice closes.
 * @return {{ close: Function }} Handle to close it programmatically.
 */
export function showNotice({ message, mode = 'auto', onClose = null } = {}) {
	if (current) {
		current.close();
	}

	const auto = mode !== 'manual';

	const notice = document.createElement('div');
	notice.className =
		'blakol-cfw-notice blakol-cfw-notice--' + (auto ? 'auto' : 'manual');
	notice.setAttribute('role', 'alert');
	notice.setAttribute('aria-live', auto ? 'polite' : 'assertive');
	// Static markup with no user data, so innerHTML is safe. The message and
	// the close label are set below.
	notice.innerHTML =
		(auto
			? '<svg class="blakol-cfw-notice__timer" viewBox="0 0 36 36" aria-hidden="true">' +
				'<circle class="blakol-cfw-notice__timer-track" cx="18" cy="18" r="15"></circle>' +
				'<circle class="blakol-cfw-notice__timer-fill" cx="18" cy="18" r="15"></circle>' +
				'</svg>'
			: '') +
		'<div class="blakol-cfw-notice__content"><p class="blakol-cfw-notice__message"></p></div>' +
		'<button type="button" class="blakol-cfw-notice__close">×</button>';

	notice.querySelector('.blakol-cfw-notice__message').textContent =
		typeof message === 'string' ? message : '';
	const closeBtn = notice.querySelector('.blakol-cfw-notice__close');
	closeBtn.setAttribute('aria-label', label('close', 'Close'));

	document.body.appendChild(notice);
	// Enter transition on the next frame.
	if (window.requestAnimationFrame) {
		window.requestAnimationFrame(() =>
			notice.classList.add('blakol-cfw-notice--in')
		);
	} else {
		notice.classList.add('blakol-cfw-notice--in');
	}

	let timer = null;
	let outside = null;
	let closed = false;

	function close() {
		if (closed) {
			return;
		}
		closed = true;
		if (timer) {
			window.clearTimeout(timer);
		}
		if (outside) {
			document.removeEventListener('click', outside, true);
		}
		notice.classList.remove('blakol-cfw-notice--in');
		window.setTimeout(() => {
			if (notice.parentNode) {
				notice.parentNode.removeChild(notice);
			}
		}, 200);
		if (current && current.el === notice) {
			current = null;
		}
		if (typeof onClose === 'function') {
			onClose();
		}
	}

	closeBtn.addEventListener('click', close);

	if (auto) {
		timer = window.setTimeout(close, AUTO_CLOSE_MS);
		// Close on a click outside. Added on the next tick so the click that
		// opened the notice does not close it; capture phase runs it first.
		outside = (event) => {
			if (!notice.contains(event.target)) {
				close();
			}
		};
		window.setTimeout(
			() => document.addEventListener('click', outside, true),
			0
		);
	} else {
		// Manual notices never close by themselves, so focus the close button
		// for keyboard users.
		closeBtn.focus();
	}

	current = { el: notice, close };
	return { close };
}

/**
 * Per-Form controller: on `blakol-cfw:form:error` it shows an `auto` notice,
 * marks the failing fields and scrolls to the first one.
 */
export default class Notifications {
	/**
	 * @param {import('./Form').default} form Owning Form controller.
	 */
	constructor(form) {
		this.form = form;
		this.boundHandler = this.handleError.bind(this);

		/**
		 * Clears a field's invalid mark once it is edited. Added on the first
		 * validation failure and removed with the Form.
		 *
		 * @type {((event: CustomEvent) => void) | null}
		 */
		this.clearOnChange = null;
	}

	/** Subscribe to the form-error event. */
	mount() {
		on(Events.FORM_ERROR, this.boundHandler);
	}

	/** Unsubscribe and close any open notice. */
	destroy() {
		off(Events.FORM_ERROR, this.boundHandler);
		if (this.clearOnChange) {
			off(Events.FIELD_CHANGE, this.clearOnChange);
			this.clearOnChange = null;
		}
		if (current) {
			current.close();
		}
	}

	/**
	 * Show a validation notice when the error belongs to this Form.
	 *
	 * @param {CustomEvent} event Bus event `{ formId, errors: [{fieldKey, message}] }`.
	 */
	handleError(event) {
		const detail = event && event.detail ? event.detail : {};
		if (detail.formId !== undefined && detail.formId !== this.form.formId) {
			return;
		}
		const errors = Array.isArray(detail.errors) ? detail.errors : [];
		if (errors.length === 0) {
			return;
		}
		// Mark and scroll while the notice is up, so the field it names is in
		// view as the shopper reads it. The notice is fixed, so the scroll
		// does not move it.
		this.markErrors(errors);
		showNotice({
			message: this.buildMessage(errors),
			mode: 'auto',
		});
		this.revealErrors(errors);
	}

	/**
	 * The notice text. One error shows its own message; several list the
	 * distinct field names, up to three, then "N more".
	 *
	 * Errors are grouped by field, so a data table with four empty cells
	 * counts once.
	 *
	 * @param {Array<{fieldKey:string, fieldLabel?:string, message:string}>} errors
	 * @return {string} The message to display in the popup.
	 */
	buildMessage(errors) {
		if (errors.length === 1) {
			const m = errors[0] && errors[0].message;
			return typeof m === 'string' && m !== ''
				? m
				: label(
						'notice_check_field',
						'Please check the highlighted field.'
					);
		}

		const names = [];
		const seen = new Set();
		errors.forEach((err) => {
			const key = err && err.fieldKey;
			const name = err && err.fieldLabel;
			if (!name || seen.has(key)) {
				return;
			}
			seen.add(key);
			names.push(name);
		});

		// No field has a label, so fall back to the count.
		if (names.length === 0) {
			return label(
				'notice_fix_many',
				'Please complete the %d highlighted fields to continue.'
			).replace('%d', String(errors.length));
		}

		const MAX_NAMED = 3;
		const shown = names.slice(0, MAX_NAMED);
		if (names.length > MAX_NAMED) {
			shown.push(
				label('notice_and_more', '%d more').replace(
					'%d',
					String(names.length - MAX_NAMED)
				)
			);
		}

		// "Still missing" fits only when every error is a blank required
		// field; a number out of range is filled in, just wrong.
		const allMissing = errors.every(
			(err) => err && err.kind === 'required'
		);
		return (
			allMissing
				? label('notice_fix_list', 'Still missing: %s.')
				: label('notice_check_list', 'Please check: %s.')
		).replace('%s', shown.join(', '));
	}

	/**
	 * Mark every offending field; the mark stays until the shopper edits
	 * that field.
	 *
	 * @param {Array<{fieldKey:string}>} errors
	 */
	markErrors(errors) {
		const root = this.form.rootElement;
		if (!root) {
			return;
		}
		errors.forEach((err) => {
			const wrapper = this.wrapperFor(err && err.fieldKey);
			if (!wrapper) {
				return;
			}
			wrapper.classList.add('blakol-cfw-form__field--invalid');
		});

		if (this.clearOnChange) {
			return;
		}
		// One listener per Form. Editing a field removes its mark; the next
		// submit adds it back if the value is still wrong.
		this.clearOnChange = (event) => {
			const key = event && event.detail ? event.detail.fieldKey : null;
			const wrapper = this.wrapperFor(key);
			if (wrapper) {
				wrapper.classList.remove('blakol-cfw-form__field--invalid');
			}
		};
		on(Events.FIELD_CHANGE, this.clearOnChange);
	}

	/**
	 * The rendered wrapper for a field key, or null when that field isn't
	 * currently in the DOM (a later step that hasn't mounted).
	 *
	 * @param {string|null} key Field key.
	 * @return {HTMLElement|null} The wrapper element.
	 */
	wrapperFor(key) {
		const root = this.form.rootElement;
		if (!root || !key) {
			return null;
		}
		return root.querySelector(
			'[data-field-key="' + String(key).replace(/"/g, '\\"') + '"]'
		);
	}

	/**
	 * Scroll to the first offending field and focus its control.
	 *
	 * @param {Array<{fieldKey:string}>} errors
	 */
	revealErrors(errors) {
		const root = this.form.rootElement;
		if (!root) {
			return;
		}
		let first = null;
		errors.forEach((err) => {
			const wrapper = this.wrapperFor(err && err.fieldKey);
			if (wrapper && !first) {
				first = wrapper;
			}
		});
		if (!first || typeof first.scrollIntoView !== 'function') {
			return;
		}
		const scroll = () =>
			first.scrollIntoView({ behavior: 'smooth', block: 'center' });
		if (window.requestAnimationFrame) {
			window.requestAnimationFrame(scroll);
		} else {
			scroll();
		}
		const control = first.querySelector('input, select, textarea, button');
		if (control && typeof control.focus === 'function') {
			// After the smooth scroll settles; `preventScroll` keeps focus from
			// scrolling again.
			window.setTimeout(() => {
				try {
					control.focus({ preventScroll: true });
				} catch (e) {
					control.focus();
				}
			}, 320);
		}
	}
}
