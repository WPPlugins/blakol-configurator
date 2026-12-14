/**
 * Renders a FORM's body as a step wizard, one `<section>` per step.
 *
 * Multi-step is a FORM setting (`settings.is_multistep`), not a display mode:
 * the host display mode (such as EmbeddedMode) mounts this class
 * for the step body and keeps its own cart wiring. The wizard logic lives in
 * the UI-free `Multistep` controller; this class is its view and reacts to the
 * `blakol-cfw:step:enter` event. Conditional logic toggles single field
 * wrappers while this class toggles their step containers, so the two never
 * conflict.
 *
 * Layouts (`settings.multistep.layout`, default `tabs`):
 *   - tabs: a step-tab strip on top, one step body at a time; the strip
 *     collapses to a single indicator on a narrow viewport.
 *   - accordion: every step is an expandable header.
 * Any other value shows as tabs. Another bundle can add layouts with a
 * subclass ({@link setWizardView}) that overrides `readLayout()` and the
 * layout methods below (`renderStepNav()`, `wrapStepsHost()`, …); every host
 * builds the view through {@link createWizardView}.
 *
 * The small structural inline styles keep the chrome usable without a
 * stylesheet; the BEM classes let a stylesheet override them. A FORM with no
 * steps renders flat, like `EmbeddedMode`.
 */

import { Events } from '../EventBus';
import Multistep from '../Multistep';
import { addToCartLook } from '../buttonLook';
import { cartFormOf, listenCartSubmit, submitCartForm } from '../cartSubmit';
import { get as getFieldHandler } from '../fields/registry';
import { label } from '../labels';
import { restoreRequired, suspendRequired } from '../requiredGuard';
import { setText } from '../setText';

/**
 * The short label for a step: its navigation label, else its title, else
 * "Step N". Used by the stepper dots and the collapsed step indicator.
 *
 * @param {{navLabel?: string, title?: string}|null} step  Compiled step, or null.
 * @param {number}                                   index Zero-based step index.
 * @return {string} The label text.
 */
function stepNavText(step, index) {
	const text = step ? step.navLabel || step.title : '';
	return text || stepNumberText(index + 1);
}

/**
 * The translatable "Step N" label for a step with no title.
 *
 * @param {number} n One-based step number.
 * @return {string} The label.
 */
function stepNumberText(n) {
	return label('step_n', 'Step %s').replace('%s', String(n));
}

/**
 * The translatable "Step X of Y" label.
 *
 * @param {number} position One-based position on the path.
 * @param {number} total    Steps on the path.
 * @return {string} The label.
 */
function stepOfText(position, total) {
	return label('step_of', 'Step %1$s of %2$s')
		.replace('%1$s', String(position))
		.replace('%2$s', String(total));
}

/**
 * WooCommerce's add-to-cart button and quantity box in a cart form. The
 * quantity box is included only when there is exactly one, so a grouped
 * product's per-row quantities are left alone.
 *
 * @param {HTMLFormElement|null} cartForm The `form.cart`, or null.
 * @return {Array<Element>} The elements (possibly empty).
 */
function wooCartControls(cartForm) {
	if (!cartForm) {
		return [];
	}
	const quantities = cartForm.querySelectorAll('.quantity');
	return [
		cartForm.querySelector(
			'button[name="add-to-cart"],.single_add_to_cart_button'
		),
		quantities.length === 1 ? quantities[0] : null,
	].filter(Boolean);
}

/**
 * Put the nodes of the steps on `path` first, in path order, and hide the
 * rest (steps of a branch not taken). A node already in place is not moved,
 * because moving it would take the focus off anything inside it.
 *
 * @param {Array<HTMLElement>} nodes One node per step index, all siblings.
 * @param {Array<number>}      path  Step indices to show, in order.
 * @return {void}
 */
function arrangeByPath(nodes, path) {
	const parent = nodes.length ? nodes[0].parentNode : null;
	if (!parent) {
		return;
	}
	path.forEach((index, pos) => {
		const node = nodes[index];
		if (node && parent.children[pos] !== node) {
			parent.insertBefore(node, parent.children[pos] || null);
		}
	});
	nodes.forEach((node, index) => {
		node.hidden = path.indexOf(index) === -1;
	});
}

/** Viewport at/below which the tab strip collapses to one indicator. */
const COMPACT_MAX_WIDTH = 600;

/**
 * Bind a Form to its root element and render it as a step wizard.
 */
export class MultistepMode {
	/**
	 * @param {import('../Form').Form} form        The Form controller.
	 * @param {HTMLElement}            rootElement The `.blakol-cfw-form-root` node.
	 * @param {Object}                 [options]   Forwarded to the `Multistep`
	 *                                             controller. `options.stepKeys` limits the wizard to one
	 *                                             routed branch; without it every step is used.
	 */
	constructor(form, rootElement, options = {}) {
		this.form = form;
		this.root = rootElement;
		this.controller = new Multistep(form, options);
		// For fields that read the step path — see `Form.stepController`.
		form.stepController = this.controller;
		// What Next reads on the last step, when the container the wizard
		// sits in has a say (`labels.finishLabel`); otherwise "Add to cart".
		this.completeLabel =
			typeof options.completeLabel === 'string' &&
			options.completeLabel !== ''
				? options.completeLabel
				: null;
		this.layout = this.readLayout();
		// Set by a host that scrolls the steps itself: the incoming step slides
		// in on Back / Next while the old one is hidden, so its scroll area is
		// not disturbed. Only layouts that show one step at a time animate
		// (`animatesSteps()`).
		this.slideTransition = !!options.slideTransition;
		// Last step index shown, for the slide direction. Null until the
		// first render, which never animates.
		this.shownStepIndex = null;
		// Where all the wizard DOM mounts: the body host, or a wrapper a
		// subclass puts inside it (`wrapHost()`).
		this.host = rootElement;
		// Where renderSteps/renderChrome mount within `host`: `host` itself,
		// or a column a layout's step nav adds beside it.
		this.contentHost = rootElement;
		this.cartForm = null;
		this.hiddenInput = null;
		this.submitListener = null;
		this.sections = [];
		this.bodies = [];
		this.heads = [];
		// Set while Next / Back moves the shopper, so only the step they land
		// on takes the keyboard focus.
		this.focusOnShow = false;
		this.tabButtons = [];
		this.tabsStrip = null;
		this.compactLabel = null;
		this.progressBar = null;
		this.progressFill = null;
		this.progressEl = null;
		this.backButton = null;
		this.nextButton = null;
		this.mql = null;
		this.handleStepEnter = this.handleStepEnter.bind(this);
		this.handleMediaChange = this.handleMediaChange.bind(this);
		this.handleFieldChange = this.handleFieldChange.bind(this);
	}

	/**
	 * Where the wizard mounts inside the body host. A subclass may put a
	 * wrapper there and return it.
	 *
	 * @param {HTMLElement} bodyHost The body host.
	 * @return {HTMLElement} The wizard's host.
	 */
	wrapHost(bodyHost) {
		return bodyHost;
	}

	/**
	 * Called once the wizard is rendered, before it starts. Nothing here; a
	 * subclass mounts its own parts.
	 *
	 * @return {void}
	 */
	mountExtras() {}

	/**
	 * Called from `unmount()`. Nothing here; a subclass removes what
	 * `mountExtras()` added.
	 *
	 * @return {void}
	 */
	unmountExtras() {}

	/**
	 * The FORM's `settings.multistep` object, or null.
	 *
	 * @return {Object|null} The multistep settings sub-object.
	 */
	multistepSettings() {
		const settings =
			this.form.payload && typeof this.form.payload.settings === 'object'
				? this.form.payload.settings
				: null;
		return settings && typeof settings.multistep === 'object'
			? settings.multistep
			: null;
	}

	/**
	 * Resolve the layout from the FORM settings.
	 *
	 * `accordion` is kept; any other value, or none, becomes `tabs`. A
	 * subclass that adds layouts returns its own ids first.
	 *
	 * @return {string} The layout.
	 */
	readLayout() {
		return this.rawLayout() === 'accordion' ? 'accordion' : 'tabs';
	}

	/**
	 * The layout's stored id, before `readLayout()` resolves it.
	 *
	 * @return {string} The raw `settings.multistep.layout`, or `tabs`.
	 */
	rawLayout() {
		const ms = this.multistepSettings();
		return ms && typeof ms.layout === 'string' ? ms.layout : 'tabs';
	}

	/**
	 * Render the wizard. Safe to call twice: the body host is tagged once
	 * mounted.
	 *
	 * The wizard renders into `bodyHost` (default: the root). When
	 * `onLastStepSubmit` is given, finishing the last step calls it instead
	 * of submitting the cart, so a popup can close itself first; the caller
	 * then owns the hidden input and the cart-form binding.
	 *
	 * @param {HTMLElement} [bodyHost]         Element to render the
	 *                                         multi-step body into.
	 *                                         Defaults to `this.root`.
	 * @param {Function}    [onLastStepSubmit] Callback to invoke once the
	 *                                         wizard completes. Defaults
	 *                                         to `submitCart()`.
	 */
	mount(bodyHost, onLastStepSubmit) {
		this.bodyHost = bodyHost || this.root;
		this.onLastStepSubmit =
			typeof onLastStepSubmit === 'function' ? onLastStepSubmit : null;

		if (this.bodyHost.dataset.cfwMsMounted === '1') {
			return;
		}
		this.bodyHost.dataset.cfwMsMounted = '1';

		this.host = this.bodyHost;
		this.contentHost = this.host;

		this.decorateRoot();

		// A host that passed a completion callback also owns the hidden
		// input and the cart-form submit binding.
		const containerOwnsCart = this.onLastStepSubmit !== null;

		if (this.controller.stepCount() === 0) {
			// No steps — behave like the embedded renderer.
			this.renderFlatFallback();
			if (!containerOwnsCart) {
				this.createHiddenInput();
				this.bindCartFormSubmit();
			}
			return;
		}

		this.host = this.wrapHost(this.bodyHost);
		this.contentHost = this.host;

		this.renderStepNav();
		this.renderSteps();
		this.renderChrome();
		if (!containerOwnsCart) {
			this.createHiddenInput();
			this.bindCartFormSubmit();
		}

		if (typeof window !== 'undefined' && window.matchMedia) {
			this.mql = window.matchMedia(`(max-width: ${COMPACT_MAX_WIDTH}px)`);
			this.mql.addEventListener('change', this.handleMediaChange);
		}

		this.mountExtras();

		// Subscribe before the controller mounts so the initial
		// `step:enter` (step 0) is caught and the first step shown.
		document.addEventListener(Events.STEP_ENTER, this.handleStepEnter);

		// A value change can re-route the step path, so the active field set
		// and the step chrome follow it. The handler filters by formId.
		document.addEventListener(Events.FIELD_CHANGE, this.handleFieldChange);

		this.controller.mount();

		// A step flow may follow the page around the wizard (the variation).
		const flow = this.controller.flow;
		if (flow && typeof flow.attachView === 'function') {
			flow.attachView(this);
		}
	}

	/**
	 * Validate and advance one step, submitting the cart when the wizard
	 * completes. Used by the Next button and by a subclass's own controls.
	 *
	 * @return {void}
	 */
	advance() {
		// `goNext()` returns true for both an advance and completion, so
		// read the last-step state first.
		const wasLast = this.controller.isLastStep();
		this.focusOnShow = !wasLast;
		const ok = this.controller.goNext();
		this.focusOnShow = false;
		if (ok && wasLast) {
			// A popup host closes itself before the cart is posted.
			if (typeof this.onLastStepSubmit === 'function') {
				this.onLastStepSubmit();
			} else {
				this.submitCart();
			}
		}
	}

	/**
	 * Remove listeners, for hosts that destroy the FORM DOM on close.
	 */
	unmount() {
		document.removeEventListener(Events.STEP_ENTER, this.handleStepEnter);
		document.removeEventListener(
			Events.FIELD_CHANGE,
			this.handleFieldChange
		);
		const flow = this.controller.flow;
		if (flow && typeof flow.detachView === 'function') {
			flow.detachView(this);
		}
		if (this.mql) {
			this.mql.removeEventListener('change', this.handleMediaChange);
		}
		this.unmountExtras();
		this.releaseCartCta();
		if (this.form.stepController === this.controller) {
			this.form.stepController = null;
		}
	}

	/**
	 * Apply the standard class and data attributes.
	 *
	 * The host mode sets `data-display-mode`; this adds
	 * `data-multistep="true"` to the root and `data-step-layout` to the body
	 * host, where layout styles apply.
	 */
	decorateRoot() {
		this.root.classList.add('blakol-cfw-form');
		this.root.setAttribute('data-multistep', 'true');
		if (this.form.uuid) {
			this.root.setAttribute('data-form-uuid', this.form.uuid);
		}
		if (this.bodyHost && this.bodyHost !== this.root) {
			this.bodyHost.classList.add('blakol-cfw-form__body');
		}
		(this.bodyHost || this.root).setAttribute(
			'data-step-layout',
			this.layout
		);
	}

	/**
	 * Render the step navigation for the layout.
	 *
	 * Tabs get a strip on top plus the compact indicator; the accordion has
	 * no separate nav.
	 */
	renderStepNav() {
		if (this.layout !== 'tabs') {
			return;
		}
		const strip = this.createStepStrip(
			'blakol-cfw-step__tabs',
			'blakol-cfw-step__tab'
		);
		strip.style.flexWrap = 'wrap';

		const compact = document.createElement('span');
		compact.className = 'blakol-cfw-step__tabs-compact';
		compact.style.display = 'none';
		strip.appendChild(compact);
		this.compactLabel = compact;
		this.host.appendChild(strip);
		this.tabsStrip = strip;
	}

	/**
	 * A step strip: a `tablist` with one button per step, collected in
	 * `this.tabButtons` so `showStep()` marks the active one.
	 *
	 * @param {string} stripClass The strip's class.
	 * @param {string} itemClass  Each button's class.
	 * @return {HTMLElement} The strip, not yet in the page.
	 */
	createStepStrip(stripClass, itemClass) {
		const count = this.controller.stepCount();
		const strip = document.createElement('div');
		strip.className = stripClass;
		strip.setAttribute('role', 'tablist');
		strip.style.display = 'flex';
		strip.style.gap = '4px';

		for (let i = 0; i < count; i++) {
			const tab = document.createElement('button');
			tab.type = 'button';
			tab.className = itemClass;
			tab.setAttribute('role', 'tab');
			tab.setAttribute('data-step-index', String(i));
			// `syncStepNav()` names, orders and hides the tabs, since the
			// steps on the path depend on the shopper's answers.
			tab.addEventListener('click', () => {
				// A step out of reach does nothing; `syncStepNav()` marks it.
				if (this.controller.canReachStep(i)) {
					this.controller.goToStep(i);
				}
			});
			strip.appendChild(tab);
			this.tabButtons.push(tab);
		}
		return strip;
	}

	/**
	 * Render one `<section class="blakol-cfw-step">` per step, each with a
	 * header (the accordion toggle, hidden in other layouts) and a body with
	 * the optional title and description and the field host.
	 */
	renderSteps() {
		const stepsHost = document.createElement('div');
		stepsHost.className = 'blakol-cfw-form__steps';
		const mountPoint = this.wrapStepsHost(stepsHost);

		const count = this.controller.stepCount();
		for (let index = 0; index < count; index++) {
			const step = this.controller.stepAt(index);

			const section = document.createElement('section');
			section.className = 'blakol-cfw-step';
			section.setAttribute('data-step-index', String(index));
			if (step && step.id !== undefined && step.id !== null) {
				section.setAttribute('data-step-id', String(step.id));
			}

			this.decorateStepSection(section);

			// Accordion header; hidden in every other layout.
			const head = document.createElement('button');
			head.type = 'button';
			head.className = 'blakol-cfw-step__head';
			head.setAttribute('data-step-index', String(index));
			head.textContent =
				step && step.title ? step.title : stepNumberText(index + 1);
			head.style.display = this.layout === 'accordion' ? 'block' : 'none';
			head.style.width = '100%';
			// `start` follows the writing direction, so RTL works too.
			head.style.textAlign = 'start';
			head.addEventListener('click', () => {
				if (this.controller.canReachStep(index)) {
					this.controller.goToStep(index);
				}
			});
			section.appendChild(head);
			this.heads.push(head);

			const body = document.createElement('div');
			body.className = 'blakol-cfw-step__body';

			// The accordion shows the title in its header instead.
			if (this.layout !== 'accordion' && step && step.title) {
				const title = document.createElement('h3');
				title.className = 'blakol-cfw-step__title';
				title.textContent = step.title;
				body.appendChild(title);
			}
			if (step && step.description) {
				const desc = document.createElement('p');
				desc.className = 'blakol-cfw-step__description';
				desc.textContent = step.description;
				body.appendChild(desc);
			}

			const fieldHost = document.createElement('div');
			fieldHost.className = 'blakol-cfw-form__fields';
			fieldHost.setAttribute('data-field-host', '');
			body.appendChild(fieldHost);

			this.renderFieldsInto(
				this.controller.fieldsForStepIndex(index),
				fieldHost
			);

			section.appendChild(body);
			stepsHost.appendChild(section);
			this.sections.push(section);
			this.bodies.push(body);
		}

		this.contentHost.appendChild(mountPoint);
	}

	/**
	 * What holds the steps container in the page: the container itself. A
	 * layout may wrap it, and returns the wrapper.
	 *
	 * @param {HTMLElement} stepsHost The steps container.
	 * @return {HTMLElement} What to mount in `contentHost`.
	 */
	wrapStepsHost(stepsHost) {
		return stepsHost;
	}

	/**
	 * Style one step section for the layout. Nothing for tabs or accordion.
	 *
	 * @param {HTMLElement} section The `<section class="blakol-cfw-step">`.
	 * @return {void}
	 */
	// eslint-disable-next-line no-unused-vars
	decorateStepSection(section) {}

	/**
	 * Render the progress bar (when `showsProgressBar()`) and the Back /
	 * Next bar.
	 */
	renderChrome() {
		if (this.showsProgressBar()) {
			const bar = document.createElement('div');
			bar.className = 'blakol-cfw-step__progressbar';
			// Screen readers read the value attributes; the visible
			// "Step X of Y" paragraph below is for sighted users.
			bar.setAttribute('role', 'progressbar');
			bar.setAttribute(
				'aria-label',
				label('progress_label', 'Form completion')
			);
			bar.setAttribute('aria-valuemin', '0');
			bar.setAttribute(
				'aria-valuemax',
				String(this.controller.stepCount() || 1)
			);
			bar.setAttribute('aria-valuenow', '0');
			bar.style.position = 'relative';
			bar.style.height = '6px';
			bar.style.background = '#e0e0e0';
			bar.style.borderRadius = '3px';
			bar.style.overflow = 'hidden';
			this.progressBar = bar;

			const fill = document.createElement('div');
			fill.className = 'blakol-cfw-step__progressbar-fill';
			fill.style.height = '100%';
			fill.style.width = '0%';
			fill.style.background = '#2271b1';
			// With reduced motion the bar still updates, without animating.
			const prefersReducedMotion =
				typeof window !== 'undefined' &&
				typeof window.matchMedia === 'function' &&
				window.matchMedia('(prefers-reduced-motion: reduce)').matches;
			fill.style.transition = prefersReducedMotion
				? 'none'
				: 'width 150ms ease';
			bar.appendChild(fill);
			this.progressFill = fill;

			const progressLabel = document.createElement('p');
			progressLabel.className = 'blakol-cfw-step__progress';
			progressLabel.setAttribute('data-step-progress', '');
			// Announced to screen readers when it changes.
			progressLabel.setAttribute('aria-live', 'polite');

			this.contentHost.appendChild(bar);
			this.contentHost.appendChild(progressLabel);
			this.progressEl = progressLabel;
		}

		const nav = document.createElement('div');
		nav.className = 'blakol-cfw-form__nav';

		const back = document.createElement('button');
		back.type = 'button';
		back.className = 'blakol-cfw-form__nav-back';
		back.textContent = label('back', 'Back');
		back.addEventListener('click', () => {
			this.focusOnShow = true;
			this.controller.goBack();
			this.focusOnShow = false;
		});

		const next = document.createElement('button');
		next.type = 'button';
		next.className = 'blakol-cfw-form__nav-next';
		// On the product page Next is the FORM's main button, so it takes
		// the shop's Add to cart look; a theme may not style plain buttons.
		// The modal styles its own.
		if (this.root.getAttribute('data-display-mode') === 'embedded') {
			next.classList.add(...addToCartLook(this.root));
		}
		next.textContent = label('next', 'Next');
		next.addEventListener('click', () => {
			this.advance();
		});

		nav.appendChild(back);
		nav.appendChild(next);
		this.contentHost.appendChild(nav);

		this.backButton = back;
		this.nextButton = next;

		this.afterStepButtons();
	}

	/**
	 * Whether the layout shows the progress bar and its "Step X of Y" line.
	 *
	 * @return {boolean} True for tabs and accordion.
	 */
	showsProgressBar() {
		return true;
	}

	/**
	 * After the Back / Next bar is in place, for a layout that adds chrome
	 * under it. Nothing for tabs or accordion.
	 *
	 * @return {void}
	 */
	afterStepButtons() {}

	/**
	 * No-steps fallback: one field host with every field, like
	 * `EmbeddedMode`.
	 */
	renderFlatFallback() {
		const host = document.createElement('div');
		host.className = 'blakol-cfw-form__fields';
		host.setAttribute('data-field-host', '');
		(this.bodyHost || this.root).appendChild(host);

		const fields = Array.isArray(this.form.fields) ? this.form.fields : [];
		this.renderFieldsInto(fields, host);
	}

	/**
	 * Render fields into a host through their registered handlers. Unknown
	 * types are skipped.
	 *
	 * @param {Array<Object>} fields Field payloads to render.
	 * @param {HTMLElement}   host   Container to append into.
	 */
	renderFieldsInto(fields, host) {
		fields.forEach((field) => {
			if (!field || typeof field.type !== 'string') {
				return;
			}
			// A field inside a Section box is rendered by the Section.
			if (field.parentFieldId) {
				return;
			}
			const handler = getFieldHandler(field.type);
			if (typeof handler !== 'function') {
				return;
			}
			handler(field, this.form, host);
		});
	}

	/**
	 * Append the hidden input that carries the values as JSON and hand it
	 * to the Form to keep in sync.
	 */
	createHiddenInput() {
		const input = document.createElement('input');
		input.type = 'hidden';
		input.name = `blakol_cfw_configuration[${this.form.formId}]`;
		input.className = 'blakol-cfw-form__values';
		this.root.appendChild(input);

		this.hiddenInput = input;
		this.form.attachHiddenInput(input);
	}

	/**
	 * Validate the whole FORM on the cart form's submit, which catches a
	 * stray Enter or a theme's own submit button. Next checks each step.
	 *
	 * @return {void}
	 */
	bindCartFormSubmit() {
		this.cartForm = cartFormOf(this.root);
		if (!this.cartForm) {
			return;
		}

		this.submitListener = (event) => {
			const ok = this.form.submit();
			if (!ok) {
				event.preventDefault();
				event.stopImmediatePropagation();
			}
		};

		listenCartSubmit(this.cartForm, this.submitListener);
	}

	/**
	 * Submit the cart form after the last step. `submitCartForm()` passes
	 * WooCommerce's `add-to-cart` button as the submitter, which WooCommerce
	 * needs to handle the post. Without a cart form, `Form.submit()` runs.
	 *
	 * @return {void}
	 */
	submitCart() {
		if (submitCartForm(this.cartForm)) {
			return;
		}
		this.form.submit();
	}

	/**
	 * Whether WooCommerce's own button is this wizard's Add to cart: true
	 * for the embedded wizard, false inside a popup, which has its own.
	 *
	 * @return {boolean} True when the native button is the call to action.
	 */
	nativeCartCta() {
		return this.onLastStepSubmit === null && !!this.cartForm;
	}

	/**
	 * Show a single Add to cart, on the last step only.
	 *
	 * In the embedded wizard, WooCommerce's quantity and button stay hidden
	 * until the last step and then serve as Add to cart, so Next hides there.
	 * In a popup, Next reads "Add to cart" on the last step instead. Runs on
	 * every step and value change, because an answer can change which step
	 * is last.
	 *
	 * @return {void}
	 */
	syncCartCta() {
		const last = this.controller.isLastStep();
		const native = this.nativeCartCta();
		if (this.nextButton) {
			this.nextButton.style.display = native && last ? 'none' : '';
			let text = label('next', 'Next');
			if (!native && last) {
				text =
					this.completeLabel || label('add_to_cart', 'Add to cart');
			}
			setText(this.nextButton, text);
		}
		if (native) {
			wooCartControls(this.cartForm).forEach((el) => {
				el.classList.toggle('blakol-cfw-cart-held', !last);
			});
			// A FORM's own final action (`data-blakol-cfw-final-action`) also
			// waits for the last step. The
			// class goes on the cart form because the action may mount later.
			this.cartForm.classList.toggle('blakol-cfw-final-held', !last);
		}
	}

	/**
	 * Show WooCommerce's controls again, on teardown.
	 *
	 * @return {void}
	 */
	releaseCartCta() {
		wooCartControls(this.cartForm).forEach((el) => {
			el.classList.remove('blakol-cfw-cart-held');
		});
		if (this.cartForm) {
			this.cartForm.classList.remove('blakol-cfw-final-held');
		}
	}

	/**
	 * Make the tabs, side list and accordion show only the shopper's
	 * current path (`navPath()`), in order.
	 *
	 * An untitled step is numbered by its place on the path, matching
	 * "Step X of Y". Runs on every step change and answer, since an answer
	 * can re-route what follows. Only steps after the current one move, so
	 * the control the shopper is using stays in place.
	 *
	 * @return {void}
	 */
	syncStepNav() {
		const path = this.controller.navPath();
		arrangeByPath(this.tabButtons, path);
		if (this.layout === 'accordion') {
			arrangeByPath(this.sections, path);
		}
		path.forEach((index, pos) => {
			const step = this.controller.stepAt(index);
			if (this.tabButtons[index]) {
				setText(this.tabButtons[index], stepNavText(step, pos));
			}
			setText(
				this.heads[index],
				step && step.title ? step.title : stepNumberText(pos + 1)
			);
		});
		// Mark steps out of reach as unavailable. `aria-disabled` rather
		// than `disabled` keeps them announced by screen readers.
		const lock = (el, index) => {
			if (!el) {
				return;
			}
			const locked = !this.controller.canReachStep(index);
			el.classList.toggle('is-locked', locked);
			if (locked) {
				el.setAttribute('aria-disabled', 'true');
			} else {
				el.removeAttribute('aria-disabled');
			}
		};
		this.tabButtons.forEach(lock);
		if (this.layout === 'accordion') {
			this.heads.forEach(lock);
		}
	}

	/**
	 * Handle `blakol-cfw:step:enter` for this Form: show the step and
	 * refresh the chrome.
	 *
	 * @param {CustomEvent} event Bus event ({ formId, stepIndex, stepKey }).
	 */
	handleStepEnter(event) {
		if (
			!event ||
			!event.detail ||
			event.detail.formId !== this.form.formId
		) {
			return;
		}
		this.showStep(Number(event.detail.stepIndex) || 0);
	}

	/**
	 * Re-apply the responsive tab collapse when the viewport crosses the
	 * breakpoint.
	 */
	handleMediaChange() {
		this.showStep(this.controller.currentStepIndex);
	}

	/**
	 * Whether the tab strip should collapse to one indicator.
	 *
	 * @return {boolean} True on a narrow viewport.
	 */
	isCompact() {
		return Boolean(this.mql && this.mql.matches);
	}

	/**
	 * Show the given step and refresh the nav, progress and buttons.
	 *
	 * @param {number} index Step index to show.
	 */
	showStep(index) {
		const { position, total } = this.controller.progressInfo();

		this.sections.forEach((section, i) => {
			const active = i === index;
			if (this.layout === 'accordion') {
				// Headers on the path stay visible; only the body collapses.
				section.style.display = '';
				const body = this.bodies[i];
				if (body) {
					body.style.display = active ? '' : 'none';
				}
				const head = this.heads[i];
				if (head) {
					head.setAttribute('aria-expanded', String(active));
					head.classList.toggle('is-active', active);
				}
			} else {
				section.style.display = this.sectionDisplay(active);
			}
			if (active) {
				section.removeAttribute('aria-hidden');
			} else {
				section.setAttribute('aria-hidden', 'true');
			}

			// A native `required` control on a hidden step would block the
			// cart submit before our listener runs. This must follow the
			// `aria-hidden` change above, which `restoreRequired` reads.
			if (active) {
				restoreRequired(section);
			} else {
				suspendRequired(section);
			}
		});

		this.syncStepNav();

		const compact = this.isCompact();
		this.tabButtons.forEach((tab, i) => {
			const isActive = i === index;
			tab.classList.toggle('is-active', isActive);
			tab.setAttribute('aria-selected', String(isActive));
			// `aria-current="step"` tells screen readers which step is
			// current, alongside `aria-selected`.
			if (isActive) {
				tab.setAttribute('aria-current', 'step');
			} else {
				tab.removeAttribute('aria-current');
			}
			// On a narrow viewport tabs show only the active one; another
			// layout's step list keeps every item.
			tab.style.display =
				this.layout === 'tabs' && compact && i !== index ? 'none' : '';
		});
		if (this.layout === 'tabs' && this.compactLabel) {
			const step = this.controller.stepAt(index);
			const navText = step ? step.navLabel || step.title : '';
			setText(
				this.compactLabel,
				navText
					? `${navText} (${position}/${total})`
					: stepOfText(position, total)
			);
			this.compactLabel.style.display = compact ? '' : 'none';
		}
		this.layoutStepShown(index, compact);

		// Position and total come from the reachable path, so skipped
		// steps are not counted.
		const pct = total > 0 ? (position / total) * 100 : 0;
		if (this.progressFill) {
			this.progressFill.style.width = `${pct}%`;
		}
		if (this.progressBar) {
			this.progressBar.setAttribute('aria-valuenow', String(position));
			this.progressBar.setAttribute('aria-valuemax', String(total));
		}
		if (this.progressEl) {
			setText(this.progressEl, stepOfText(position, total));
		}
		if (this.backButton) {
			this.backButton.disabled = this.controller.isFirstStep();
		}
		this.syncCartCta();
		this.refreshNextButton();

		// Last, so the section is already visible.
		this.maybeAnimateStep(index);

		if (this.focusOnShow) {
			this.focusOnShow = false;
			this.focusStep(index);
		}
	}

	/**
	 * Move the keyboard focus to the step Next / Back just showed.
	 *
	 * The focus goes to the step title (the accordion header, or the body
	 * labelled "Step N" for an untitled step), so a screen reader reads the
	 * new step. Focus does not scroll: a dialog scrolls its own body, and on
	 * the page a title above the screen is scrolled back into view.
	 *
	 * @param {number} index The step shown.
	 * @return {void}
	 */
	focusStep(index) {
		let target = this.layout === 'accordion' ? this.heads[index] : null;
		const body = this.bodies[index];
		if (!target && body) {
			target = body.querySelector('.blakol-cfw-step__title') || body;
			if (!target.hasAttribute('tabindex')) {
				target.setAttribute('tabindex', '-1');
				if (target === body) {
					body.setAttribute('role', 'group');
					body.setAttribute('aria-label', stepNumberText(index + 1));
				}
			}
		}
		if (!target || typeof target.focus !== 'function') {
			return;
		}
		target.focus({ preventScroll: true });
		if (!target.closest('[role="dialog"]')) {
			const top = target.getBoundingClientRect().top;
			if (top < 0) {
				window.scrollBy(0, top - 16);
			}
		}
	}

	/**
	 * Slide the newly active step in, when `slideTransition` is on.
	 *
	 * A one-shot CSS animation whose direction follows Next or Back. Skipped
	 * for a layout that does not animate steps (`animatesSteps()`), on the
	 * first render and when the step does not change. The stylesheet handles
	 * reduced motion.
	 *
	 * @param {number} index The now-active step index.
	 * @return {void}
	 */
	maybeAnimateStep(index) {
		const prev = this.shownStepIndex;
		this.shownStepIndex = index;
		if (
			!this.slideTransition ||
			!this.animatesSteps() ||
			prev === null ||
			prev === index
		) {
			return;
		}
		const section = this.sections[index];
		if (!section) {
			return;
		}
		const enter =
			index < prev
				? 'blakol-cfw-step--slide-back'
				: 'blakol-cfw-step--slide-next';
		// Retrigger the CSS animation on every change: drop both direction
		// classes, force a reflow, then add the fresh one.
		section.classList.remove(
			'blakol-cfw-step--slide-next',
			'blakol-cfw-step--slide-back'
		);
		void section.offsetWidth;
		section.classList.add(enter);
	}

	/**
	 * The `display` of a step section that is not the accordion's: only the
	 * active step shows.
	 *
	 * @param {boolean} active Whether it is the step shown.
	 * @return {string} The display value.
	 */
	sectionDisplay(active) {
		return active ? '' : 'none';
	}

	/**
	 * After `showStep()` marked the step nav, for a layout that moves its
	 * own parts with the step or the viewport. Nothing for tabs or accordion.
	 *
	 * @param {number}  index   The step shown.
	 * @param {boolean} compact Whether the viewport is narrow.
	 * @return {void}
	 */
	// eslint-disable-next-line no-unused-vars
	layoutStepShown(index, compact) {}

	/**
	 * Whether the incoming step may slide in (`slideTransition`). Not for
	 * the accordion, which keeps every header in place.
	 *
	 * @return {boolean} True when steps animate.
	 */
	animatesSteps() {
		return this.layout !== 'accordion';
	}

	/**
	 * Keep the Next button in step with the shopper's input, for a layout
	 * that gates it. Runs on every step and value change. Nothing for tabs
	 * or accordion.
	 *
	 * @return {void}
	 */
	refreshNextButton() {}

	/**
	 * React to a value change in this Form.
	 *
	 * A change can re-route the step path, so the controller recomputes
	 * which fields are off the path (they stay out of `Form.validate()`,
	 * like `CartIntegration::graph_inactive_keys` on the server) and
	 * `showStep()` redraws the step list, progress and buttons.
	 *
	 * @param {CustomEvent} event Bus event from `Form.setValue`.
	 * @return {void}
	 */
	handleFieldChange(event) {
		if (
			!event ||
			!event.detail ||
			event.detail.formId !== this.form.formId
		) {
			return;
		}
		this.controller.refreshGraphInactiveFields();
		this.showStep(this.controller.currentStepIndex);
	}
}

/**
 * The view class {@link createWizardView} builds.
 *
 * @type {typeof MultistepMode}
 */
let WizardView = MultistepMode;

/**
 * Let another bundle build every wizard with its own subclass, for example
 * one that adds layouts.
 *
 * @param {typeof MultistepMode|null} ViewClass A subclass of MultistepMode, or null for the default.
 */
export function setWizardView(ViewClass) {
	WizardView =
		typeof ViewClass === 'function' &&
		ViewClass.prototype instanceof MultistepMode
			? ViewClass
			: MultistepMode;
}

/**
 * Build a wizard view. Every host (Embedded, the popups, the cart editor)
 * goes through this, so a subclass set with {@link setWizardView} applies
 * everywhere.
 *
 * @param {import('../Form').Form} form    Owning Form.
 * @param {HTMLElement}            root    The FORM root.
 * @param {Object}                 options Options for the view.
 * @return {MultistepMode} The view.
 */
export function createWizardView(form, root, options) {
	return new WizardView(form, root, options);
}

export default MultistepMode;
