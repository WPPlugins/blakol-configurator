/**
 * Set an element's text only when it differs from what it already shows.
 *
 * The wizard refreshes its labels on every answer. Replacing an unchanged
 * text node makes page translators such as TranslatePress blank it while
 * they look up a translation, so the layout jumps on each keystroke.
 *
 * @param {HTMLElement|null} el   The element.
 * @param {string}           text The text it should read.
 */
export function setText(el, text) {
	if (el && el.textContent !== text) {
		el.textContent = text;
	}
}
