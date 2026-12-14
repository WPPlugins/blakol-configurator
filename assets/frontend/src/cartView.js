/**
 * Cart and checkout view of a configured line. Finds the marker that
 * CartViewer.php adds through `woocommerce_get_item_data`, hides the plain
 * selection rows, and shows a "Customized" badge with a "View details"
 * trigger for the full configuration (selections and price breakdown).
 *
 * The `cart_summary_display` option picks the presentation: `modal` (default),
 * a read-only dialog, or `inline`, a panel that expands under the line
 * (`cartSummaryInline.js`). Both use `cartSummaryBody.js` and are wired
 * through `wireTrigger()`.
 *
 * The modal has a `<div data-blakol-cfw-cart-modal-actions>` slot for extra
 * buttons such as an extension's Edit, and opening either presentation dispatches
 * `blakol-cfw:cart:configuration:view` on `document` with
 * `detail: { uuid, formId }`. Without JS the marker stays hidden and the plain
 * rows show.
 */

import './answer-table.css';
import './cart-view.css';
import { buildSummaryBody } from './cartSummaryBody';
import {
	findLineContainer,
	pruneOrphanPanels,
	wireInlineToggle,
} from './cartSummaryInline';

(function () {
	'use strict';

	const MARKER_SELECTOR =
		'.blakol-cfw-cart-view-marker[data-blakol-cfw-cart-view]';
	/** Server-rendered badge wrapper (`woocommerce_after_cart_item_name`). */
	const SSR_SELECTOR = '.blakol-cfw-cart-view[data-blakol-cfw-cart-ssr]';
	/**
	 * Marker attribute meaning the payload is on the server-rendered badge
	 * instead, so it is not printed twice when the cart fires both hooks.
	 */
	const PAYLOAD_ON_BADGE = 'data-blakol-cfw-payload-on-badge';
	/**
	 * Our own DOM on a cart page: the configuration modals, the inline summary
	 * panels (which sit inside a cart line) and an extension's edit modal. Mutations
	 * inside these never add a cart line, so the observer skips them.
	 */
	const OWN_DOM_SELECTOR =
		'.blakol-cfw-form-root, .blakol-cfw-cart-edit-loader, .blakol-cfw-cart-modal-overlay, .blakol-cfw-cart-summary, .blakol-cfw-cart-summary-row';
	const PROCESSED_FLAG = 'blakolCfwCartViewProcessed';
	const VIEW_EVENT = 'blakol-cfw:cart:configuration:view';
	/**
	 * Our rows in a line's details list: an answer (the server's tag,
	 * `CartIntegration::CART_ROW_TAG`) or the marker's own row.
	 */
	const OWN_ROW = '.blakol-cfw-cart-row, .blakol-cfw-cart-view-marker';
	/** The lists a cart line's details sit in: classic, order, block. */
	const DETAILS_LISTS =
		'.variation, .wc-item-meta, .wc-block-components-product-details';

	let activeModal = null;
	let lastTrigger = null;

	/**
	 * The badges this file built, each with the marker it was built from.
	 *
	 * The block cart does not know about our badges: when it replaces a
	 * line's details (and the marker with them), the old badge stays. A built
	 * badge is removed once its marker is gone (`pruneOrphanBadges()`).
	 *
	 * @type {Array<{marker: HTMLElement, nodes: Node[]}>}
	 */
	let built = [];

	/**
	 * Whether this page should render the badge and "View details".
	 *
	 * The cart and the checkout have separate settings. The server decides
	 * which page this is and sends the answer in the boot payload, because the
	 * block cart and checkout share one Store API response. With no payload
	 * the details render.
	 *
	 * @return {boolean} True when the details should render.
	 */
	function showDetails() {
		const boot = window.blakolCfwCartView;
		if (!boot || typeof boot !== 'object') {
			return true;
		}
		return boot.showDetails !== false;
	}

	/**
	 * The store-wide summary settings, resolved by
	 * `CartViewer::summary_config()` and sent once in the boot payload.
	 * A missing or malformed payload falls back to `modal`.
	 *
	 * @return {Object} `{ display, columns, showPrices, toggleHtml, titleHtml, labels }`.
	 */
	function summaryConfig() {
		const boot = window.blakolCfwCartView;
		const cfg = boot && typeof boot === 'object' ? boot.summary : null;
		if (!cfg || typeof cfg !== 'object') {
			return { display: 'modal', labels: {} };
		}
		return cfg;
	}

	/**
	 * Whether the inline panel replaces the modal on this store.
	 *
	 * @return {boolean} True when `cart_summary_display` is `inline`.
	 */
	function isInline() {
		return summaryConfig().display === 'inline';
	}

	/**
	 * Wire a line's trigger to the presentation the store chose. Used for
	 * both server-rendered and script-built badges.
	 *
	 * @param {Object}      payload Parsed view payload.
	 * @param {HTMLElement} trigger The trigger button.
	 */
	function wireTrigger(payload, trigger) {
		if (!trigger || trigger.dataset[PROCESSED_FLAG] === '1') {
			return;
		}
		trigger.dataset[PROCESSED_FLAG] = '1';

		if (isInline()) {
			wireInlineToggle(payload, trigger, summaryConfig(), () =>
				dispatchViewEvent(payload)
			);
			return;
		}

		trigger.addEventListener('click', (e) => {
			e.preventDefault();
			openModal(payload, trigger);
		});
	}

	/**
	 * Parse the marker's `data-blakol-cfw-cart-view` JSON payload. Returns
	 * null on malformed input, for example cart data changed by another
	 * plugin.
	 *
	 * @param {HTMLElement} marker Marker span to read the payload from.
	 * @return {Object|null} Parsed payload, or null on any malformed input.
	 */
	function parsePayload(marker) {
		const raw = marker.getAttribute('data-blakol-cfw-cart-view');
		if (!raw) {
			return null;
		}
		try {
			const payload = JSON.parse(raw);
			if (!payload || typeof payload !== 'object') {
				return null;
			}
			if (
				!Array.isArray(payload.selections) ||
				payload.selections.length === 0
			) {
				return null;
			}
			if (typeof payload.labels !== 'object' || payload.labels === null) {
				return null;
			}
			return payload;
		} catch (e) {
			return null;
		}
	}

	/**
	 * Hide our selection rows on a line by adding a class to its container.
	 * The CSS hides only our rows (the `.blakol-cfw-cart-row` answers and the
	 * marker's row), so the variation and other plugins' rows stay. A list
	 * holding only our rows is hidden whole, leaving no gap. Safe to repeat.
	 *
	 * @param {HTMLElement} container
	 */
	function hideInlineRows(container) {
		container.classList.add('blakol-cfw-cart-view-host');
		container.querySelectorAll(DETAILS_LISTS).forEach((list) => {
			// A classic dt labels the dd after it, so only the dds count.
			const rows = Array.from(list.children).filter(
				(el) => el.tagName !== 'DT'
			);
			const others = rows.filter(
				(el) => !el.matches(OWN_ROW) && !el.querySelector(OWN_ROW)
			);
			list.classList.toggle(
				'blakol-cfw-cart-view-ours',
				rows.length > 0 && others.length === 0
			);
			// The block cart ends every row but the last with " / ". Ours
			// come last and are hidden, so mark the last visible row and the
			// stylesheet drops its slash.
			rows.forEach((el) =>
				el.classList.toggle(
					'blakol-cfw-cart-view-last',
					el === others[others.length - 1]
				)
			);
		});
	}

	/**
	 * Build the badge and trigger.
	 *
	 * Returns a fragment: in inline mode the badge chips sit outside the
	 * wrapper on their own line, as in `CartViewer::render_badge_after_name()`,
	 * so the trigger and the Edit button share the line below and the opened
	 * panel lands between them.
	 *
	 * @param {Object} payload Parsed payload from the marker.
	 * @return {DocumentFragment} Chips (inline mode only) followed by the wrapper.
	 */
	function buildBadge(payload) {
		const frag = document.createDocumentFragment();
		const inline = isInline();

		const wrap = document.createElement('span');
		wrap.className = 'blakol-cfw-cart-view';
		wrap.setAttribute('data-uuid', payload.uuid);
		wrap.setAttribute('data-form-id', String(payload.formId));

		// Per-line badge switch (`blakol_cfw_show_cart_badge`); only an
		// explicit `false` hides it. The trigger always renders.
		if (payload.showBadge !== false) {
			const pill = document.createElement('span');
			pill.className = 'blakol-cfw-cart-view__badge';
			// Custom badge HTML (Settings → Cart & Checkout, or the FORM's own
			// setting) when set, otherwise the translated text. `badgeHtml` is
			// sanitized with `wp_kses_post` on save and on render.
			const badgeHtml = payload.labels.badgeHtml;
			if (typeof badgeHtml === 'string' && badgeHtml !== '') {
				pill.classList.add('blakol-cfw-cart-view__badge--custom');
				pill.innerHTML = badgeHtml;
			} else {
				pill.textContent = payload.labels.badge;
			}
			if (inline) {
				pill.classList.add('blakol-cfw-cart-view__badge--line');
				frag.appendChild(pill);
			} else {
				wrap.appendChild(pill);
			}
		}

		const trigger = document.createElement('button');
		trigger.type = 'button';
		trigger.className = 'blakol-cfw-cart-view__trigger';
		// The same label choice as the server-rendered trigger: a custom
		// `cart_summary_toggle_html`, else the built-in label for the mode.
		// `wireTrigger()` sets it again once the open state is known.
		const cfg = summaryConfig();
		if (cfg.toggleHtml) {
			trigger.innerHTML = cfg.toggleHtml;
		} else if (isInline()) {
			trigger.textContent =
				(cfg.labels && cfg.labels.toggle) || 'Show build details';
		} else {
			trigger.textContent = payload.labels.view;
		}
		wrap.appendChild(trigger);
		frag.appendChild(wrap);

		// Not wired here: the inline panel is inserted next to the wrapper,
		// so `processMarker()` wires the trigger once the badge is in the page.
		return frag;
	}

	/**
	 * Build the modal DOM. Returns the overlay element.
	 *
	 * @param {Object} payload Parsed payload from the marker.
	 * @return {HTMLElement} Overlay element wrapping the accessible dialog.
	 */
	function buildModal(payload) {
		const overlay = document.createElement('div');
		overlay.className = 'blakol-cfw-cart-modal-overlay';
		overlay.setAttribute('data-uuid', payload.uuid);

		const dialog = document.createElement('div');
		dialog.className = 'blakol-cfw-cart-modal';
		dialog.setAttribute('role', 'dialog');
		dialog.setAttribute('aria-modal', 'true');
		dialog.setAttribute('tabindex', '-1');
		const titleId = 'blakol-cfw-cart-modal-title-' + payload.uuid;
		dialog.setAttribute('aria-labelledby', titleId);

		// Header
		const header = document.createElement('div');
		header.className = 'blakol-cfw-cart-modal__header';

		const title = document.createElement('h2');
		title.className = 'blakol-cfw-cart-modal__title';
		title.id = titleId;
		title.textContent = payload.labels.title;
		header.appendChild(title);

		const closeBtn = document.createElement('button');
		closeBtn.type = 'button';
		closeBtn.className = 'blakol-cfw-cart-modal__close';
		closeBtn.setAttribute('aria-label', payload.labels.close);
		closeBtn.innerHTML = '&times;';
		closeBtn.addEventListener('click', (e) => {
			e.preventDefault();
			closeModal();
		});
		header.appendChild(closeBtn);

		dialog.appendChild(header);

		// Body
		const body = document.createElement('div');
		body.className = 'blakol-cfw-cart-modal__body';

		// Selections and price breakdown, from the same builder as the inline
		// panel. The modal always shows prices; `cart_summary_show_prices`
		// applies to the inline panel only.
		body.appendChild(buildSummaryBody(payload, { showPrices: true }));

		dialog.appendChild(body);

		// Footer actions slot, for extra buttons such as an extension's Edit.
		const actions = document.createElement('div');
		actions.className = 'blakol-cfw-cart-modal__actions';
		actions.setAttribute('data-blakol-cfw-cart-modal-actions', '');
		actions.setAttribute('data-uuid', payload.uuid);
		actions.setAttribute('data-form-id', String(payload.formId));
		dialog.appendChild(actions);

		overlay.appendChild(dialog);

		// A click on the overlay itself, not inside the dialog, closes it.
		overlay.addEventListener('click', (e) => {
			if (e.target === overlay) {
				closeModal();
			}
		});

		return overlay;
	}

	/**
	 * Dispatch the public event for "the shopper opened this configuration",
	 * from both the modal and the inline panel.
	 *
	 * @param {Object} payload Parsed view payload.
	 */
	function dispatchViewEvent(payload) {
		try {
			document.dispatchEvent(
				new CustomEvent(VIEW_EVENT, {
					detail: { uuid: payload.uuid, formId: payload.formId },
					bubbles: true,
				})
			);
		} catch (e) {
			// Very old browsers without CustomEvent; not fatal.
		}
	}

	/**
	 * Open the modal for a given payload, moving focus into it and
	 * dispatching the view event.
	 *
	 * @param {Object}      payload
	 * @param {HTMLElement} trigger
	 */
	function openModal(payload, trigger) {
		if (activeModal) {
			closeModal();
		}

		lastTrigger = trigger;
		const overlay = buildModal(payload);
		document.body.appendChild(overlay);
		document.body.classList.add('blakol-cfw-cart-modal-open');
		activeModal = overlay;

		// Trap focus
		document.addEventListener('keydown', handleKeydown);

		// Move focus to dialog
		const dialog = overlay.querySelector('.blakol-cfw-cart-modal');
		if (dialog) {
			dialog.focus();
		}

		// Public event for extensions.
		dispatchViewEvent(payload);
	}

	/**
	 * Close the active modal and restore focus to the original trigger.
	 */
	function closeModal() {
		if (!activeModal) {
			return;
		}
		if (activeModal.parentNode) {
			activeModal.parentNode.removeChild(activeModal);
		}
		document.body.classList.remove('blakol-cfw-cart-modal-open');
		document.removeEventListener('keydown', handleKeydown);
		activeModal = null;

		if (lastTrigger && typeof lastTrigger.focus === 'function') {
			lastTrigger.focus();
		}
		lastTrigger = null;
	}

	/**
	 * Keydown while the modal is open: Escape closes it, Tab stays inside.
	 *
	 * @param {KeyboardEvent} e
	 */
	function handleKeydown(e) {
		if (!activeModal) {
			return;
		}
		if (e.key === 'Escape' || e.key === 'Esc') {
			e.preventDefault();
			closeModal();
			return;
		}
		if (e.key !== 'Tab') {
			return;
		}
		const focusable = activeModal.querySelectorAll(
			'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])'
		);
		if (focusable.length === 0) {
			e.preventDefault();
			return;
		}
		const first = focusable[0];
		const last = focusable[focusable.length - 1];
		const current = activeModal.ownerDocument.activeElement;
		if (e.shiftKey && current === first) {
			e.preventDefault();
			last.focus();
		} else if (!e.shiftKey && current === last) {
			e.preventDefault();
			first.focus();
		}
	}

	/**
	 * Find a server-rendered badge for this line, if there is one.
	 *
	 * Matches on the CONFIGURATION uuid rather than position, so a theme may
	 * move the markup. Falls back to the whole document, since a theme may
	 * put the marker and the badge in different containers.
	 *
	 * @param {HTMLElement|null} container Resolved line container.
	 * @param {HTMLElement}      marker    The marker element.
	 * @param {string}           uuid      CONFIGURATION uuid.
	 * @return {HTMLElement|null} The server-rendered wrapper, or null.
	 */
	function findServerBadge(container, marker, uuid) {
		if (!uuid) {
			return null;
		}
		const selector =
			'.blakol-cfw-cart-view[data-blakol-cfw-cart-ssr][data-uuid="' +
			// Escape quotes so a stray one cannot break the selector.
			String(uuid).replace(/"/g, '\\"') +
			'"]';
		const scope = container || marker.closest('tr, li, div') || document;
		return (
			scope.querySelector(selector) || document.querySelector(selector)
		);
	}

	/**
	 * Process a single marker: hide our rows on its line and add the badge
	 * and trigger beside the line's details. Runs once per marker.
	 *
	 * @param {HTMLElement} marker
	 */
	function processMarker(marker) {
		if (marker.dataset[PROCESSED_FLAG] === '1') {
			return;
		}

		// An empty marker: the payload is on the server-rendered badge, which
		// `processServerBadge()` has wired. The marker still tells us which
		// line's rows to hide.
		if (marker.hasAttribute(PAYLOAD_ON_BADGE)) {
			const host = findLineContainer(marker);
			if (host) {
				hideInlineRows(host);
			}
			marker.dataset[PROCESSED_FLAG] = '1';
			return;
		}

		const payload = parsePayload(marker);
		if (!payload) {
			return;
		}
		const container = findLineContainer(marker);
		if (container) {
			hideInlineRows(container);
		}

		// Details turned off for this page (cart or checkout setting): the
		// rows stay hidden, but no badge or "View details" is rendered.
		if (!showDetails()) {
			marker.dataset[PROCESSED_FLAG] = '1';
			return;
		}

		// Server-rendered badge (classic cart, `woocommerce_after_cart_item_name`):
		// only wire its trigger. Pages without that hook, such as the checkout
		// review table and the block cart, build one below.
		const ssr = findServerBadge(container, marker, payload.uuid);
		if (ssr) {
			wireTrigger(
				payload,
				ssr.querySelector('.blakol-cfw-cart-view__trigger')
			);
			marker.dataset[PROCESSED_FLAG] = '1';
			return;
		}

		const badge = buildBadge(payload);
		// Read these before inserting: `badge` is a fragment and empties
		// on insert.
		const wrap = badge.querySelector('.blakol-cfw-cart-view');
		built.push({ marker, nodes: Array.from(badge.childNodes) });

		// Insert the badge outside any details list, since a list holding
		// only our rows is hidden whole. Place it after the last adjacent
		// list, so the block cart's variation list stays above it.
		const metaWrapper = marker.closest(DETAILS_LISTS);
		if (metaWrapper && metaWrapper.parentNode) {
			let anchor = metaWrapper;
			while (
				anchor.nextElementSibling &&
				anchor.nextElementSibling.matches(DETAILS_LISTS)
			) {
				anchor = anchor.nextElementSibling;
			}
			anchor.parentNode.insertBefore(badge, anchor.nextSibling);
		} else if (container) {
			container.appendChild(badge);
		} else {
			marker.parentNode.insertBefore(badge, marker);
		}

		// Wire after inserting: the inline panel goes next to the wrapper,
		// which needs a parent.
		wireTrigger(
			payload,
			wrap && wrap.querySelector('.blakol-cfw-cart-view__trigger')
		);
		marker.dataset[PROCESSED_FLAG] = '1';
	}

	/**
	 * Activate a server-rendered badge from the payload it carries.
	 *
	 * The badge comes from `woocommerce_after_cart_item_name` and the marker
	 * from `woocommerce_get_item_data`. A custom cart template may fire only
	 * the first, so the badge must work without a marker.
	 *
	 * @param {HTMLElement} badge The `[data-blakol-cfw-cart-ssr]` wrapper.
	 */
	function processServerBadge(badge) {
		if (badge.dataset[PROCESSED_FLAG] === '1') {
			return;
		}
		const payload = parsePayload(badge);
		if (!payload) {
			// No payload on the badge; leave it to the marker path.
			return;
		}
		badge.dataset[PROCESSED_FLAG] = '1';

		if (!showDetails()) {
			return;
		}

		wireTrigger(
			payload,
			badge.querySelector('.blakol-cfw-cart-view__trigger')
		);
	}

	/**
	 * Remove the built badges whose marker has left the page. Runs after the
	 * scan has built badges for the new markers, so a re-rendered line keeps
	 * one.
	 */
	function pruneOrphanBadges() {
		built = built.filter((entry) => {
			if (entry.marker.isConnected) {
				return true;
			}
			entry.nodes.forEach((node) => {
				if (node.parentNode) {
					node.parentNode.removeChild(node);
				}
			});
			return false;
		});
	}

	/**
	 * Scan the document for anything unprocessed and process it.
	 *
	 * Server badges first: when a line has both, the badge holds the payload
	 * and the marker is empty.
	 */
	function scan() {
		document.querySelectorAll(SSR_SELECTOR).forEach(processServerBadge);
		document.querySelectorAll(MARKER_SELECTOR).forEach(processMarker);
		// After the re-wiring above, so a re-rendered line keeps its badge
		// and panel. Badges first, because a panel stays while any trigger,
		// even a stale one, still points at it.
		pruneOrphanBadges();
		pruneOrphanPanels();
	}

	/**
	 * Watch for re-renders: the block cart rebuilds its list on quantity
	 * changes, coupons and so on, and each rebuild brings new markers.
	 *
	 * The observer covers the whole document, including an extension's edit modal in
	 * `document.body`. It skips mutations inside our own DOM (the badges
	 * `scan()` adds would otherwise re-trigger it) and runs at most one scan
	 * per animation frame, so the wizard's step animations do not stutter.
	 */
	function watchBlockReRenders() {
		if (typeof MutationObserver !== 'function') {
			return;
		}

		let queued = false;
		const schedule = () => {
			if (queued) {
				return;
			}
			queued = true;
			const run = () => {
				queued = false;
				scan();
			};
			if (typeof window.requestAnimationFrame === 'function') {
				window.requestAnimationFrame(run);
			} else {
				window.setTimeout(run, 16);
			}
		};

		const observer = new MutationObserver((records) => {
			const relevant = records.some((record) => {
				const target = record.target;
				return (
					target &&
					1 === target.nodeType &&
					typeof target.closest === 'function' &&
					!target.closest(OWN_DOM_SELECTOR)
				);
			});
			if (relevant) {
				schedule();
			}
		});
		observer.observe(document.body, {
			childList: true,
			subtree: true,
		});
	}

	// Boot
	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', () => {
			scan();
			watchBlockReRenders();
		});
	} else {
		scan();
		watchBlockReRenders();
	}
})();
