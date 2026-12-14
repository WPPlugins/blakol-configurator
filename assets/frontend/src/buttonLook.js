/**
 * The shop's Add to cart look, for a FORM's main button (the wizard's Next on
 * the product page). A separate module, so any bundle can use it.
 */

import { cartFormOf } from './cartSubmit';

/**
 * The classes of WooCommerce's Add to cart button (`button alt`, a block
 * theme's `wp-element-button`), without the ones scripts use to find the real
 * add-to-cart button.
 *
 * @param {HTMLElement} root The FORM root.
 * @return {string[]} Class names.
 */
export function addToCartLook(root) {
	const cartForm = cartFormOf(root);
	const button = cartForm
		? cartForm.querySelector(
				'button[name="add-to-cart"],.single_add_to_cart_button'
			)
		: null;
	const classes = button
		? Array.from(button.classList).filter(
				(c) =>
					c !== 'single_add_to_cart_button' &&
					c !== 'disabled' &&
					c.indexOf('wc-variation') !== 0 &&
					c.indexOf('blakol-cfw') !== 0
			)
		: [];
	return classes.length > 0 ? classes : ['button', 'alt'];
}
