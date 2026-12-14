/**
 * The inline cart summary: when `cart_summary_display` is `inline`, the cart
 * line's "View details" control expands a panel of the shopper's selections
 * in place instead of opening the modal.
 *
 * It is a disclosure, not a dialog: the toggle flips `hidden` and
 * `aria-expanded` and focus does not move.
 *
 * The open state is kept by CONFIGURATION uuid in memory, so a panel stays
 * open when the block cart re-renders its lines. The panel's class is in
 * `cartView.js`'s `OWN_DOM_SELECTOR`, so opening it does not trigger a new
 * scan of the document.
 */

import { buildSummaryBody } from './cartSummaryBody';

/** Marks a trigger this module has already wired. */
const WIRED_FLAG = 'blakolCfwInlineWired';

/**
 * Ancestors that scope a single cart or checkout line, most specific first:
 * the classic and block line classes, then a `<tr>` or `<li>`.
 */
const LINE_SELECTORS = [
	'.cart_item',
	'.wc-block-cart-items__row',
	'.wc-block-components-order-summary-item',
	'tr',
	'li',
];

/** Class on the full-width row this module inserts after a table line. */
const PANEL_ROW_CLASS = 'blakol-cfw-cart-summary-row';

/**
 * A line that is one flex row whose children must stay side by side: the
 * block checkout's order summary (picture, name and details, price). Treated
 * like a table line: the controls stay with the name and the panel goes
 * beneath the whole line, full width.
 */
const ROW_LINE_SELECTOR = '.wc-block-components-order-summary-item';

/**
 * Class for the element the theme renders the chips and controls into. It
 * sets `flex-wrap: wrap`, so the chips' full-width flex basis can push the
 * trigger and Edit button to the next line. No effect on a non-flex container.
 */
const LINE_HOST_CLASS = 'blakol-cfw-cart-view-line';

/**
 * Class on the full-width row the trigger and Edit button are moved into.
 * The chips stay beside the product name.
 */
const CONTROLS_ROW_CLASS = 'blakol-cfw-cart-view-controls';

/**
 * Attribute the server puts on the controls it rendered. The stylesheet keeps
 * them invisible until they are moved into place.
 */
const PLACING_ATTR = 'data-blakol-cfw-cart-placing';

/** Class that cancels {@see PLACING_ATTR} once the element is in position. */
const PLACED_CLASS = 'blakol-cfw-placed';

/**
 * Reveal the controls once they are in place. Safe to repeat, since a
 * re-render brings back server markup with the attribute.
 *
 * @param {HTMLElement|null} wrapper The `.blakol-cfw-cart-view` wrapper.
 * @param {HTMLElement|null} scope   Where to look for an extension's Edit button.
 */
function markPlaced(wrapper, scope) {
	if (wrapper) {
		wrapper.classList.add(PLACED_CLASS);
	}
	const edit = scope ? scope.querySelector('[' + PLACING_ATTR + ']') : null;
	if (edit) {
		edit.classList.add(PLACED_CLASS);
	}
}

/**
 * Find the closest ancestor that scopes one cart or checkout line. Also used
 * by `cartView.js` to find the line whose rows it hides.
 *
 * @param {HTMLElement} el Any element inside the line.
 * @return {HTMLElement|null} Container scoping a single line, or null.
 */
export function findLineContainer(el) {
	for (const sel of LINE_SELECTORS) {
		const found = el.closest(sel);
		if (found) {
			return found;
		}
	}
	return el.parentElement;
}

/**
 * CONFIGURATION uuids whose panel is open. Module-level, so it outlives a
 * re-rendered line.
 *
 * @type {Set<string>}
 */
const expanded = new Set();

/**
 * DOM id of a line's panel. Must match `CartViewer::panel_id()` in PHP, which
 * writes it into the server-rendered trigger's `aria-controls`.
 *
 * @param {string} uuid CONFIGURATION uuid.
 * @return {string} Element id.
 */
export function panelId(uuid) {
	return 'blakol-cfw-cart-summary-' + uuid;
}

/**
 * Set the trigger's label for the current state.
 *
 * A custom `cart_summary_toggle_html` is used in both states, with
 * `aria-expanded` carrying the state. Only the built-in label switches
 * between "Show build details" and "Hide build details".
 *
 * @param {Object}      config Resolved `summary` boot config.
 * @param {boolean}     isOpen Whether the panel is currently expanded.
 * @param {HTMLElement} btn    The trigger.
 */
function applyLabel(config, isOpen, btn) {
	if (config.toggleHtml) {
		// Custom markup does not change with the state, so write it once.
		if (btn.dataset.blakolCfwLabelled !== '1') {
			btn.innerHTML = config.toggleHtml;
			btn.dataset.blakolCfwLabelled = '1';
		}
		return;
	}
	const labels = config.labels || {};
	btn.textContent = isOpen
		? labels.toggleOpen || 'Hide build details'
		: labels.toggle || 'Show build details';
}

/**
 * Build the panel for a line.
 *
 * @param {Object} payload Parsed view payload.
 * @param {Object} config  Resolved `summary` boot config.
 * @return {HTMLElement} The panel element, collapsed.
 */
function buildPanel(payload, config) {
	const panel = document.createElement('div');
	panel.className = 'blakol-cfw-cart-summary';
	if (config.columns === 2) {
		panel.classList.add('blakol-cfw-cart-summary--cols-2');
	}
	if (config.labelPosition === 'above') {
		panel.classList.add('blakol-cfw-cart-summary--labels-above');
	}
	panel.id = panelId(payload.uuid);
	panel.setAttribute('data-uuid', payload.uuid);
	// Not hidden here: on a table line the row around the panel is what
	// collapses, and `mountPanel()` decides that.

	const title = document.createElement('h3');
	title.className = 'blakol-cfw-cart-summary__title';
	if (config.titleHtml) {
		// Custom heading markup, without the built-in heading style.
		title.classList.add('blakol-cfw-cart-summary__title--custom');
		// Sanitized with `wp_kses_post` on save and again in
		// `CartViewer::summary_config()`.
		title.innerHTML = config.titleHtml;
	} else {
		title.classList.add('blakol-cfw-cart-summary__title--default');
		title.textContent =
			(config.labels && config.labels.title) || 'Your build';
	}
	panel.appendChild(title);

	// Same builder as the modal, without its "Your selections" heading,
	// since the panel has its own title.
	panel.appendChild(
		buildSummaryBody(payload, {
			showPrices: config.showPrices !== false,
			headings: false,
		})
	);

	// The public actions slot (`data-blakol-cfw-cart-modal-actions`), kept in
	// inline mode so third-party code that adds buttons to the modal still
	// finds it.
	const actions = document.createElement('div');
	actions.className = 'blakol-cfw-cart-summary__actions';
	actions.setAttribute('data-blakol-cfw-cart-modal-actions', '');
	actions.setAttribute('data-uuid', payload.uuid);
	actions.setAttribute('data-form-id', String(payload.formId));
	panel.appendChild(actions);

	return panel;
}

/**
 * How many columns a table line spans. Sums `colSpan` rather than counting
 * cells, since a theme may merge cells.
 *
 * @param {HTMLElement} row The `<tr>`.
 * @return {number} Total columns, at least 1.
 */
function countColumns(row) {
	let total = 0;
	for (const cell of row.children) {
		total += cell.colSpan || 1;
	}
	return Math.max(total, 1);
}

/**
 * The line's direct child that contains a given element, which on a card
 * layout is the block holding the picture, name and controls. Returns null
 * when the element is not inside the line.
 *
 * @param {HTMLElement} line Line container.
 * @param {HTMLElement} el   Element inside it.
 * @return {HTMLElement|null} The line's direct child holding `el`.
 */
function topBlockFor(line, el) {
	let node = el;
	while (node && node.parentNode !== line) {
		node = node.parentNode;
		if (!node || node === document.body) {
			return null;
		}
	}
	return node;
}

/**
 * Move the controls out of the theme's product block into a full-width row
 * directly beneath it, so they line up with the panel they open.
 *
 * Only our two elements move: the `.blakol-cfw-cart-view` wrapper and the
 * Edit button. The badge chips and anything else the theme put there stay
 * beside the product name.
 *
 * Skipped on a table line, where a `<div>` cannot be a child of `<tr>` (the
 * panel gets a `colspan` row instead, see {@see mountPanel()}), and when the
 * controls are already a direct child of the line.
 *
 * @param {HTMLElement|null} line    The line container.
 * @param {HTMLElement|null} block   The line's direct child holding the trigger.
 * @param {HTMLElement}      trigger The disclosure control.
 * @return {HTMLElement|null} The row created, or null when nothing was moved.
 */
function hoistControls(line, block, trigger) {
	if (
		!line ||
		!block ||
		'TR' === line.tagName ||
		line.matches(ROW_LINE_SELECTOR)
	) {
		return null;
	}

	const wrapper = trigger.closest('.blakol-cfw-cart-view');
	if (!wrapper || wrapper.parentElement === line) {
		return null;
	}

	const row = document.createElement('div');
	row.className = CONTROLS_ROW_CLASS + ' ' + LINE_HOST_CLASS;

	row.appendChild(wrapper);
	const edit = block.querySelector('[data-cfw-cart-edit]');
	if (edit) {
		row.appendChild(edit);
	}

	line.insertBefore(row, block.nextSibling);
	return row;
}

/**
 * Put the panel in the page and return the element that collapses.
 *
 * The panel spans the full cart line. On a table row (WooCommerce's classic
 * and block carts) it gets a `colspan` row of its own below the line. On
 * other layouts (a checkout `<li>`, a card built of divs) it goes right after
 * the line's child that holds the trigger, as a sibling rather than inside
 * it, because that block is usually a flex row where it would become one more
 * column.
 *
 * @param {HTMLElement}      panel   The built panel.
 * @param {HTMLElement|null} line    The line container.
 * @param {HTMLElement}      trigger The disclosure control.
 * @param {HTMLElement|null} anchor  The line's child the panel follows: the
 *                                   moved controls row when there is one.
 * @return {HTMLElement} The element whose `hidden` is toggled.
 */
function mountPanel(panel, line, trigger, anchor) {
	if (line && 'TR' === line.tagName && line.parentNode) {
		const row = document.createElement('tr');
		row.className = PANEL_ROW_CLASS;
		const cell = document.createElement('td');
		cell.colSpan = countColumns(line);
		cell.appendChild(panel);
		row.appendChild(cell);
		line.parentNode.insertBefore(row, line.nextSibling);
		return row;
	}

	// A single flex row (the block checkout's summary line): the panel goes
	// right after the line, full width, like the table row in the cart.
	if (line && line.matches(ROW_LINE_SELECTOR) && line.parentNode) {
		line.parentNode.insertBefore(panel, line.nextSibling);
		return panel;
	}

	if (line) {
		const after = anchor || topBlockFor(line, trigger);
		if (after) {
			line.insertBefore(panel, after.nextSibling);
		} else {
			line.appendChild(panel);
		}
		return panel;
	}

	// No line container found: keep the panel next to its control.
	const wrapper = trigger.closest('.blakol-cfw-cart-view') || trigger;
	if (wrapper.parentNode) {
		wrapper.parentNode.insertBefore(panel, wrapper.nextSibling);
	}
	return panel;
}

/**
 * The element whose `hidden` collapses a panel: the panel itself, or the
 * full-width row around it on a table line.
 *
 * @param {HTMLElement} panel The panel.
 * @return {HTMLElement} The collapsible element.
 */
function hostOf(panel) {
	return panel.closest('.' + PANEL_ROW_CLASS) || panel;
}

/**
 * Expand or collapse a line's panel.
 *
 * @param {HTMLElement} host    The collapsible element (panel, or its row).
 * @param {HTMLElement} trigger The disclosure control.
 * @param {Object}      payload Parsed view payload.
 * @param {Object}      config  Resolved `summary` boot config.
 * @param {boolean}     open    Target state.
 * @param {Function}    onOpen  Called when the panel becomes visible.
 */
function setOpen(host, trigger, payload, config, open, onOpen) {
	host.hidden = !open;
	trigger.setAttribute('aria-expanded', open ? 'true' : 'false');
	applyLabel(config, open, trigger);

	if (open) {
		expanded.add(payload.uuid);
		if (typeof onOpen === 'function') {
			onOpen();
		}
	} else {
		expanded.delete(payload.uuid);
	}
}

/**
 * Remove the panels of lines that are gone.
 *
 * Removing a product from the block cart removes its row but not the row this
 * module inserted. Run after each scan: a panel whose trigger is no longer in
 * the document has no line, while a re-rendered line has its new trigger
 * wired by then and keeps its panel.
 *
 * @return {void}
 */
export function pruneOrphanPanels() {
	document
		.querySelectorAll('.blakol-cfw-cart-summary[id]')
		.forEach((panel) => {
			if (!document.querySelector(`[aria-controls="${panel.id}"]`)) {
				hostOf(panel).remove();
			}
		});
}

/**
 * Turn a line's trigger into a disclosure and give it a panel.
 *
 * Runs once per trigger and is safe to call again after the cart re-renders:
 * a new trigger gets a new panel, open or closed as that uuid was last left.
 *
 * @param {Object}      payload Parsed view payload for the line.
 * @param {HTMLElement} trigger The trigger button, server-rendered by
 *                              `CartViewer::render_trigger()` on the classic
 *                              cart, built by `cartView.js` everywhere else.
 * @param {Object}      config  Resolved `summary` boot config.
 * @param {Function}    onOpen  Called on expand (dispatches the public
 *                              `blakol-cfw:cart:configuration:view` event).
 */
export function wireInlineToggle(payload, trigger, config, onOpen) {
	if (!trigger || trigger.dataset[WIRED_FLAG] === '1') {
		return;
	}
	trigger.dataset[WIRED_FLAG] = '1';
	trigger.classList.add('blakol-cfw-cart-view__trigger--disclosure');
	if (config.toggleHtml) {
		trigger.classList.add('blakol-cfw-cart-view__trigger--custom');
	}
	trigger.setAttribute('aria-controls', panelId(payload.uuid));

	// The chips' container gets the wrap class whether or not the controls
	// move (see LINE_HOST_CLASS). Found before the move, which reparents the
	// wrapper.
	const wrapper = trigger.closest('.blakol-cfw-cart-view');
	const chipsHost = wrapper ? wrapper.parentElement : trigger.parentElement;
	if (chipsHost) {
		chipsHost.classList.add(LINE_HOST_CLASS);
	}

	// Move the controls into a full-width row above the panel. Null on a
	// table line and when they are already at the line's top level.
	const line = findLineContainer(trigger);
	const block = line ? topBlockFor(line, trigger) : null;
	const controls = hoistControls(line, block, trigger);

	// Reuse the place of a panel already in the DOM for this uuid, but rebuild
	// its contents: editing a line keeps its uuid while its answers change.
	let panel = document.getElementById(panelId(payload.uuid));
	let host;

	if (panel) {
		const fresh = buildPanel(payload, config);
		panel.replaceWith(fresh);
		panel = fresh;
		host = hostOf(panel);
		// The block cart inserts a re-rendered line after our row, so move
		// the panel back directly beneath its line.
		const after =
			line && (line.tagName === 'TR' || line.matches(ROW_LINE_SELECTOR))
				? line
				: null;
		if (after && after.nextElementSibling !== host && after.parentNode) {
			after.parentNode.insertBefore(host, after.nextSibling);
		}
	} else {
		panel = buildPanel(payload, config);
		host = mountPanel(panel, line, trigger, controls || block);
	}

	setOpen(
		host,
		trigger,
		payload,
		config,
		expanded.has(payload.uuid),
		null // Restoring the state is not the shopper opening the panel.
	);

	trigger.addEventListener('click', (e) => {
		e.preventDefault();
		setOpen(host, trigger, payload, config, host.hidden, onOpen);
	});

	// Everything is in place: reveal the server-rendered controls. Look for
	// the Edit button in the moved row, or else in the line.
	markPlaced(wrapper, controls || line);
}
