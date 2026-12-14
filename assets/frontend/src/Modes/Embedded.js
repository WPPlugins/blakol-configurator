/**
 * The embedded display mode: the FORM renders inline on the product page,
 * one instance per `.blakol-cfw-form-root`.
 *
 * It decorates the root, renders each field through its handler from
 * `fields/registry.js`, adds the hidden `blakol_cfw_configuration[<form_id>]`
 * input that carries the values with add-to-cart, and validates on cart
 * submit, cancelling it only when validation fails.
 */

import { cartFormOf, listenCartSubmit } from '../cartSubmit';
import { get as getFieldHandler } from '../fields/registry';
import { bindProductPrice } from '../productPrice';
import { createWizardView } from './Multistep';

/**
 * Binds a Form to its root element and to the surrounding cart form.
 *
 * For a multistep FORM it hands the body to `MultistepMode`, which then sets
 * up the hidden input and the cart submit binding on the same root.
 */
export class EmbeddedMode {
	/**
	 * @param {import('../Form').Form} form        The Form controller.
	 * @param {HTMLElement}            rootElement The `.blakol-cfw-form-root` node.
	 */
	constructor(form, rootElement) {
		this.form = form;
		this.root = rootElement;
		this.cartForm = null;
		this.hiddenInput = null;
		this.submitListener = null;
		this.multistep = null;
	}

	/**
	 * Mount the FORM. A second call on the same root does nothing.
	 */
	mount() {
		if (this.root.dataset.cfwMounted === '1') {
			return;
		}
		this.root.dataset.cfwMounted = '1';

		this.decorateRoot();

		// Keep the product page's price in step with the choices. Bound before
		// the multistep branch returns, so a wizard gets it too.
		bindProductPrice(this.form, this.root);

		// A multistep FORM is rendered by MultistepMode, including its hidden
		// input and cart submit binding.
		if (this.isMultistep()) {
			const bodyHost = document.createElement('div');
			bodyHost.className = 'blakol-cfw-form__body';
			this.root.appendChild(bodyHost);
			this.multistep = createWizardView(this.form, this.root);
			this.multistep.mount(bodyHost);
			return;
		}

		this.createFieldHost();
		this.renderFields();
		this.createHiddenInput();
		this.bindCartFormSubmit();
	}

	/**
	 * Whether the payload asks for a multistep wizard. The server sets the
	 * flag in `ScriptLoader::build_form_payload`, from `settings.is_multistep`
	 * or from the deprecated `multistep` display mode.
	 *
	 * @return {boolean} True when the multi-step body should render.
	 */
	isMultistep() {
		return this.form && this.form.payload
			? this.form.payload.isMultistep === true
			: false;
	}

	/**
	 * Add the root class and data attributes that scripts and styles rely on.
	 */
	decorateRoot() {
		this.root.classList.add('blakol-cfw-form');
		this.root.setAttribute('data-display-mode', 'embedded');
		if (this.form.uuid) {
			this.root.setAttribute('data-form-uuid', this.form.uuid);
		}
	}

	/**
	 * Add the container that `renderFields()` renders into.
	 */
	createFieldHost() {
		const host = document.createElement('div');
		host.className = 'blakol-cfw-form__fields';
		host.setAttribute('data-field-host', '');
		this.root.appendChild(host);
		this.fieldHost = host;
	}

	/**
	 * Render each field through its handler from `fields/registry.js`.
	 *
	 * A type without a handler (one whose script did not load, for
	 * example) is skipped, so the rest of the FORM works.
	 */
	renderFields() {
		if (!this.fieldHost || !Array.isArray(this.form.fields)) {
			return;
		}
		this.form.fields.forEach((field) => {
			if (!field || typeof field.type !== 'string') {
				return;
			}
			// A field inside a Section is rendered by the Section's handler.
			// `parentFieldId` is a positive id or null.
			if (field.parentFieldId) {
				return;
			}
			const handler = getFieldHandler(field.type);
			if (typeof handler !== 'function') {
				return;
			}
			handler(field, this.form, this.fieldHost);
		});
	}

	/**
	 * Add the hidden input that carries the values as JSON, and hand it to
	 * the Form to keep in sync.
	 *
	 * The `blakol_cfw_configuration[<form_id>]` name lets the cart read
	 * several configurations from one request.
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
	 * Validate on cart form submit and cancel the submission only when
	 * validation fails.
	 *
	 * Without a cart form (a theme or page builder removed it) the binding is
	 * skipped and the FORM still works through the JS API.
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
}

export default EmbeddedMode;
