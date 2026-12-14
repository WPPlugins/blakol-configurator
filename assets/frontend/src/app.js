/**
 * The configurator's storefront runtime, shared by every frontend entry.
 *
 * Reads the `window.blakolCfwBoot` payload that `ScriptLoader.php` inlines,
 * exposes the public `window.blakolCfw` API, and once {@link start} runs
 * mounts every `.blakol-cfw-form-root` on DOM ready. Each mounted Form fires
 * `blakol-cfw:form:ready`.
 *
 * The free field types, the engines and Embedded mode are here. Another
 * entry can add field types, display modes and features with {@link extend}
 * before it calls {@link start}; this module knows none of them.
 */

import EventBus, { Events, dispatch, on, off } from './EventBus';
import Form from './Form';
import EmbeddedMode from './Modes/Embedded';
import ConditionalLogic from './ConditionalLogic';
import PricingEngine from './PricingEngine';
import Notifications, { showNotice } from './Notifications';
import Multistep from './Multistep';
import { registerFieldPriceFilter } from './priceFilters';

// Free field handlers. Each module registers itself when imported, so a new
// free field type needs an import here.
import './fields/TextField';
import './fields/TextareaField';
import './fields/NumberField';
import './fields/EmailField';
import './fields/TelephoneField';
import './fields/SelectField';
import './fields/RadioField';
import './fields/CheckboxField';
import './fields/CheckboxGroupField';
import './fields/DateField';
import './fields/FileUploadField';
import './fields/HtmlField';
import './fields/SeparatorField';

const ROOT_SELECTOR = '.blakol-cfw-form-root';

/**
 * What {@link extend} added.
 *
 *   - `fieldLoaders`: field type → loader, used only when a FORM on the page
 *     (repeater children included) has that type. The module registers its
 *     handler when imported.
 *   - `modeLoaders`: display mode → loader resolving to the mode class as
 *     `.default`. A FORM whose mode has no loader shows embedded.
 *   - `modeResolvers`: `(payload) => modeId|null`, asked before the FORM's
 *     own display mode.
 *   - `beforeMount`: `(boot) => Promise|void`, awaited before any FORM mounts.
 *   - `formMounted`: `(form, root, payload) => void`, after a FORM's mode and
 *     engines mount and before it reports ready.
 */
const extensions = {
	fieldLoaders: {},
	modeLoaders: {},
	modeResolvers: [],
	beforeMount: [],
	formMounted: [],
};

/**
 * Add field types, display modes and features. Call it before {@link start}.
 *
 * @param {Object}                                  ext                 What to add.
 * @param {Record<string, () => Promise<unknown>>}  [ext.fieldLoaders]  Field type → loader.
 * @param {Record<string, () => Promise<Object>>}   [ext.modeLoaders]   Mode id → loader.
 * @param {Array<(payload: Object) => string|null>} [ext.modeResolvers] Mode pickers.
 * @param {Array<(boot: Object) => (Promise|void)>} [ext.beforeMount]   Awaited before mounting.
 * @param {Array<Function>}                         [ext.formMounted]   `(form, root, payload)`, after each FORM mounts.
 */
export function extend(ext) {
	if (!ext || typeof ext !== 'object') {
		return;
	}
	Object.assign(extensions.fieldLoaders, ext.fieldLoaders || {});
	Object.assign(extensions.modeLoaders, ext.modeLoaders || {});
	['modeResolvers', 'beforeMount', 'formMounted'].forEach((key) => {
		(Array.isArray(ext[key]) ? ext[key] : []).forEach((fn) => {
			if (typeof fn === 'function') {
				extensions[key].push(fn);
			}
		});
	});
}

/**
 * Read the inlined boot payload, or an empty shape when the script runs
 * without one.
 *
 * @return {{ productId: number, language: string, forms: Array<Object> }} Normalised boot payload with safe defaults.
 */
function readBootPayload() {
	const raw = window.blakolCfwBoot;
	if (!raw || typeof raw !== 'object') {
		return { productId: 0, language: '', forms: [] };
	}

	return {
		productId: Number(raw.productId) || 0,
		language: typeof raw.language === 'string' ? raw.language : '',
		forms: Array.isArray(raw.forms) ? raw.forms : [],
	};
}

const boot = readBootPayload();

/**
 * Compiled FORM payloads by FORM ID.
 *
 * @type {Map<number, Object>}
 */
const payloadsByFormId = new Map();
boot.forms.forEach((formPayload) => {
	const id = Number(formPayload && formPayload.id) || 0;
	if (id > 0) {
		payloadsByFormId.set(id, formPayload);
	}
});

/**
 * Mounted Forms by FORM ID, and by product ID (a list in DOM order).
 */
const formsByFormId = new Map();
const formsByProductId = new Map();

/**
 * The container mode for a payload: the first resolver's answer, else the
 * FORM's display mode when a loader exists for it, else `'embedded'` (which
 * also covers the old `displayMode: 'multistep'` value).
 *
 * @param {Object} payload Compiled FORM payload.
 * @return {string} Mode id.
 */
function containerModeFor(payload) {
	for (const resolve of extensions.modeResolvers) {
		const picked = resolve(payload);
		if (typeof picked === 'string' && '' !== picked) {
			return picked;
		}
	}
	const dm =
		payload.displayMode === 'multistep' ? 'embedded' : payload.displayMode;
	return extensions.modeLoaders[dm] ? dm : 'embedded';
}

/**
 * Collect every `type` string anywhere in the payloads, so nested fields
 * such as repeater children are found too. Only types with a loader load
 * anything, so unrelated `type` keys are harmless.
 *
 * @param {unknown}     node Payload (array/object) to walk.
 * @param {Set<string>} acc  Accumulator set.
 * @return {Set<string>} The accumulator, for chaining.
 */
export function collectFieldTypes(node, acc) {
	if (!node || typeof node !== 'object') {
		return acc;
	}
	if (Array.isArray(node)) {
		node.forEach((child) => collectFieldTypes(child, acc));
		return acc;
	}
	if (typeof node.type === 'string') {
		acc.add(node.type);
	}
	Object.keys(node).forEach((key) => collectFieldTypes(node[key], acc));
	return acc;
}

/**
 * Load the handlers {@link extend} added for these field types.
 *
 * @param {Set<string>} types    Field types found.
 * @param {boolean}     tolerant Whether a failed load is skipped (true) or
 *                               rejects (false).
 * @return {Promise<Array>} Resolves once every load settles.
 */
export function loadFieldTypes(types, tolerant = true) {
	return Promise.all(
		Array.from(types)
			.filter((t) => extensions.fieldLoaders[t])
			.map((t) =>
				tolerant
					? extensions.fieldLoaders[t]().catch(() => null)
					: extensions.fieldLoaders[t]()
			)
	);
}

/**
 * Whether any of these fields uses the given pricing mode.
 *
 * @param {Array<Object>} fields Compiled field payloads.
 * @param {string}        mode   Pricing mode.
 * @return {boolean} True when one of them uses it.
 */
export function pricedBy(fields, mode) {
	return fields.some((f) => f && f.pricing && f.pricing.mode === mode);
}

/**
 * Add a skeleton placeholder to a root while chunks load. Removed before
 * mount.
 *
 * @param {HTMLElement} root FORM root element.
 */
function addSkeleton(root) {
	if (
		root.dataset.cfwMounted === '1' ||
		root.querySelector('.blakol-cfw-skeleton')
	) {
		return;
	}
	const sk = document.createElement('div');
	sk.className = 'blakol-cfw-skeleton';
	sk.setAttribute('aria-hidden', 'true');
	root.appendChild(sk);
}

/**
 * Remove the placeholder `addSkeleton()` added.
 *
 * @param {HTMLElement} root FORM root element.
 */
function removeSkeleton(root) {
	const sk = root.querySelector('.blakol-cfw-skeleton');
	if (sk && sk.parentNode === root) {
		root.removeChild(sk);
	}
}

/**
 * Create and mount a Form and its mode for every root, once the needed
 * chunks have loaded. Mounting twice is harmless thanks to the
 * `data-cfw-mounted` flag.
 *
 * @param {Record<string, Function>} modeCtors Resolved mode classes by mode id.
 */
function instantiateForms(modeCtors) {
	const roots = document.querySelectorAll(ROOT_SELECTOR);
	roots.forEach((root) => {
		const formId = Number(root.dataset.formId) || 0;
		const productId = Number(root.dataset.productId) || boot.productId || 0;

		const payload = payloadsByFormId.get(formId);
		if (!payload) {
			return;
		}

		// The field theme class. The `--blakol-cfw-*` tokens on `.blakol-cfw-form`
		// do the styling in every display mode; the modal box itself is not
		// themed. Only the `default` theme exists for now.
		root.classList.add('blakol-cfw-theme-default');

		const form = new Form(payload, root);

		// Pick the container. A mode whose chunk failed to load falls back to
		// Embedded, so the FORM always renders.
		const modeId = containerModeFor(payload);
		let mode;
		if ('embedded' === modeId || typeof modeCtors[modeId] !== 'function') {
			mode = new EmbeddedMode(form, root);
		} else {
			const ModeClass = modeCtors[modeId];
			mode = new ModeClass(form, root);
		}
		mode.mount();

		// Conditional logic mounts after the fields render and evaluates
		// synchronously, so hidden fields are hidden before the first paint.
		const conditions = new ConditionalLogic(form);
		conditions.mount();
		form.conditionalLogic = conditions;

		// Pricing mounts after conditional logic (visibility decides which
		// fields charge) but before notifyReady.
		const pricing = new PricingEngine(form);
		pricing.mount();
		form.pricingEngine = pricing;

		// Shows `form:error` as a popup and scrolls to the field that blocked
		// "Next" or "Add to cart".
		const notifications = new Notifications(form);
		notifications.mount();
		form.notifications = notifications;

		extensions.formMounted.forEach((fn) => fn(form, root, payload));

		formsByFormId.set(formId, form);
		const list = formsByProductId.get(productId) || [];
		list.push(form);
		formsByProductId.set(productId, list);

		form.notifyReady();
	});
}

/**
 * Load the chunks the page's FORMs use (field types, display modes, the
 * `beforeMount` work), then mount them.
 *
 * @return {Promise<void>} Resolves once every FORM is mounted.
 */
async function loadAndInstantiate() {
	const roots = Array.from(document.querySelectorAll(ROOT_SELECTOR));
	if (0 === roots.length) {
		return;
	}

	// Skeletons cover the load time.
	roots.forEach(addSkeleton);

	// 1) Active display modes across all roots → resolve to constructors.
	const neededModes = new Set();
	roots.forEach((root) => {
		const payload = payloadsByFormId.get(Number(root.dataset.formId) || 0);
		if (payload) {
			const m = containerModeFor(payload);
			if (extensions.modeLoaders[m]) {
				neededModes.add(m);
			}
		}
	});
	const modeCtors = {};
	// A chunk that fails to load must not break the page: a missing mode
	// falls back to Embedded, a missing field type is skipped.
	await Promise.all(
		Array.from(neededModes).map(async (m) => {
			const mod = await extensions.modeLoaders[m]().catch(() => null);
			if (mod) {
				modeCtors[m] = mod.default;
			}
		})
	);

	// 2) Field-type handlers (side-effect register).
	await loadFieldTypes(collectFieldTypes(boot.forms, new Set()));

	// 3) Whatever the extensions need before the first mount.
	await Promise.all(extensions.beforeMount.map((fn) => fn(boot)));

	roots.forEach(removeSkeleton);
	instantiateForms(modeCtors);
}

/**
 * The public JavaScript API.
 */
window.blakolCfw = {
	events: Events,
	dispatch,
	on,
	off,
	boot,

	/**
	 * Register a field-price filter. It must match a PHP
	 * `blakol_cfw_field_price_contribution` callback so both totals agree.
	 */
	registerFieldPriceFilter,

	/**
	 * Show a notification popup, the same kind the configurator uses for
	 * validation messages.
	 *
	 * @param {string}          message           Plain-text message.
	 * @param {Object}          [options]
	 * @param {'auto'|'manual'} [options.mode]    `'auto'` (3s auto-close +
	 *                                            clock, the default) or
	 *                                            `'manual'` (verbose; close
	 *                                            button only).
	 * @param {Function}        [options.onClose] Called after it closes.
	 * @return {{ close: Function }} Handle to close it programmatically.
	 */
	notify(message, options = {}) {
		return showNotice({
			message,
			mode: options.mode === 'manual' ? 'manual' : 'auto',
			onClose:
				typeof options.onClose === 'function' ? options.onClose : null,
		});
	},

	/**
	 * Return one Form for the given product (first in DOM order; pass
	 * `formId` to disambiguate).
	 *
	 * @param {number}      productId Product id.
	 * @param {number|null} formId    Optional internal FORM id.
	 * @return {Form|undefined}       Matching Form, or undefined.
	 */
	form(productId, formId = null) {
		const list = formsByProductId.get(Number(productId)) || [];
		if (formId !== null && formId !== undefined) {
			return list.find((f) => f.formId === Number(formId));
		}
		return list[0];
	},

	/**
	 * Return every Form mounted for the given product, in DOM order.
	 *
	 * @param {number} productId Product id.
	 * @return {Form[]} Array (possibly empty); a fresh copy each call.
	 */
	forms(productId) {
		const list = formsByProductId.get(Number(productId)) || [];
		return list.slice();
	},
};

/**
 * Mount the page's FORMs on DOM ready (now, when the bundle loaded after
 * DOMContentLoaded). Each entry calls it once, after any {@link extend}.
 */
export function start() {
	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', () => {
			loadAndInstantiate();
		});
	} else {
		loadAndInstantiate();
	}
}

// Re-exported so a bundle importing this module shares the same EventBus
// and engines. The public API is `window.blakolCfw`, not these exports.
export {
	EventBus,
	Events,
	dispatch,
	on,
	off,
	Form,
	EmbeddedMode,
	ConditionalLogic,
	PricingEngine,
	Multistep,
};
