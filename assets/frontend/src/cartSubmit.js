/**
 * Add to cart from code, shared by every display mode.
 *
 * Submits the surrounding `<form class="cart">` with WooCommerce's
 * `add-to-cart` button as the `requestSubmit()` submitter. Without a
 * submitter the button's `name=value` is not posted, and
 * `WC_Form_Handler::add_to_cart_action` silently adds nothing.
 *
 * The submitter is looked up most specific first, and only among valid
 * submit controls (anything else makes `requestSubmit()` throw): the button
 * named `add-to-cart`, then `.single_add_to_cart_button`, then any submit
 * control. With no match the form is submitted without one, which works for
 * themes that send `add-to-cart` as a hidden input. Browsers without
 * `requestSubmit` fall back to `form.submit()`, which loses the button value.
 *
 * @param {HTMLFormElement|null} cartForm The surrounding cart form, if any.
 * @return {boolean} `true` when a submission was triggered; `false` when
 *                   there was no cart form to submit.
 */
export function submitCartForm(cartForm) {
	if (!cartForm) {
		return false;
	}
	if (typeof cartForm.requestSubmit !== 'function') {
		cartForm.submit();
		return true;
	}
	const submitter =
		cartForm.querySelector(
			'button[name="add-to-cart"][type="submit"],' +
				'button[name="add-to-cart"]:not([type]),' +
				'input[type="submit"][name="add-to-cart"]'
		) ||
		cartForm.querySelector(
			'button.single_add_to_cart_button[type="submit"],' +
				'button.single_add_to_cart_button:not([type]),' +
				'input[type="submit"].single_add_to_cart_button'
		) ||
		cartForm.querySelector('button[type="submit"],input[type="submit"]');
	cartForm.requestSubmit(submitter || null);
	return true;
}

/**
 * WooCommerce's "Add to Cart + Options" block
 * (`woocommerce/add-to-cart-with-options`). Its form has the same named fields
 * as the classic `form.cart`, but WooCommerce's script adds through the Store
 * API with only the product, quantity and variation, so the FORM's answers
 * would be lost.
 */
const BLOCK_CART_FORM = 'form.wc-block-add-to-cart-with-options';

/**
 * The add-to-cart form a FORM root sits in: WooCommerce's classic
 * `form.cart`, or the "Add to Cart + Options" block's form.
 *
 * @param {HTMLElement} root The FORM root.
 * @return {HTMLFormElement|null} The form, or null.
 */
export function cartFormOf(root) {
	return root.closest('form.cart') || root.closest(BLOCK_CART_FORM);
}

/** Block form → the FORM submit listeners registered on it. */
const blockListeners = new WeakMap();
let blockHookInstalled = false;

/**
 * Send a block form the classic way: a POST of all its fields, ours
 * included, and a page reload. `HTMLFormElement.prototype.submit` fires no
 * `submit` event, so WooCommerce's script does not see it.
 *
 * @param {HTMLFormElement} form The block form.
 */
function postClassically(form) {
	form.setAttribute('method', 'post');
	HTMLFormElement.prototype.submit.call(form);
}

/**
 * One document-level, capture-phase `submit` listener for every block form
 * holding a FORM, so it runs before WooCommerce's own script.
 *
 * The FORM's listeners run first, as on a classic form. If one cancels the
 * submit, WooCommerce's script is stopped too. If WooCommerce marked the form
 * `is-invalid` (no variation chosen yet), its script runs and shows its
 * message. Otherwise its script is stopped and the form is posted the
 * classic way.
 */
function installBlockHook() {
	if (blockHookInstalled) {
		return;
	}
	blockHookInstalled = true;
	document.addEventListener(
		'submit',
		(event) => {
			const form = event.target;
			const listeners = blockListeners.get(form);
			if (!listeners) {
				return;
			}
			for (const listener of listeners) {
				listener(event);
				if (event.defaultPrevented) {
					break;
				}
			}
			if (event.defaultPrevented) {
				event.stopImmediatePropagation();
				return;
			}
			if (form.classList.contains('is-invalid')) {
				return;
			}
			event.preventDefault();
			event.stopImmediatePropagation();
			postClassically(form);
		},
		true
	);
}

/**
 * Listen to the add-to-cart form's submit; every FORM mode hooks it this way.
 * On a classic `form.cart` this is a plain `submit` listener; on the
 * "Add to Cart + Options" block the submit is taken over so the FORM's
 * answers are sent ({@link installBlockHook}).
 *
 * @param {HTMLFormElement} form     The add-to-cart form.
 * @param {Function}        listener The FORM's submit listener.
 */
export function listenCartSubmit(form, listener) {
	if (!form.matches(BLOCK_CART_FORM)) {
		form.addEventListener('submit', listener);
		return;
	}
	installBlockHook();
	const listeners = blockListeners.get(form) || [];
	listeners.push(listener);
	blockListeners.set(form, listeners);
}

export default submitCartForm;
