/**
 * Scrubber for HTML written by the shop manager.
 *
 * Parses the string into a detached fragment and removes `script`, `style`,
 * `iframe`, `object`, `embed` and `link` tags, `on*` handlers and
 * `javascript:` URLs before anything reaches the page.
 *
 * The content is trusted like post content and PHP already runs it through
 * `wp_kses_post()`; this is a second line of defense. Used by the `html`
 * field and by option descriptions on choice and swatch fields.
 */

const STRIP_TAGS = ['script', 'style', 'iframe', 'object', 'embed', 'link'];

/**
 * Parse a trusted-author HTML string into a scrubbed `DocumentFragment`.
 *
 * @param {string} html Raw HTML string.
 * @return {DocumentFragment} Sanitised fragment ready to append.
 */
export function scrub(html) {
	const tpl = document.createElement('template');
	tpl.innerHTML = String(html);

	STRIP_TAGS.forEach((tag) => {
		tpl.content.querySelectorAll(tag).forEach((node) => node.remove());
	});

	tpl.content.querySelectorAll('*').forEach((el) => {
		Array.from(el.attributes).forEach((attr) => {
			const name = attr.name.toLowerCase();
			const value = attr.value.toLowerCase().replace(/\s+/g, '');
			if (
				name.startsWith('on') ||
				((name === 'href' || name === 'src' || name === 'xlink:href') &&
					value.startsWith('javascript:'))
			) {
				el.removeAttribute(attr.name);
			}
		});
	});

	return tpl.content;
}

export default scrub;
