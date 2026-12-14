/**
 * Interactive renderer for the `html` field type (display-only).
 *
 * Mirrors `src/FieldTypes/Free/HtmlField.php`. Shows content written by the
 * shop manager (headings, instructions, fine print) and collects no value.
 *
 * The content is trusted like post content, and PHP runs it through
 * `wp_kses_post()`. Here it also passes through `htmlScrub` as a second line
 * of defense against a pasted snippet with scripts or `on*` handlers.
 */

import { scrub } from './htmlScrub';
import { register } from './registry';

register('html', (field, form, container) => {
	const config =
		field.config && typeof field.config === 'object' ? field.config : {};
	const content = typeof config.content === 'string' ? config.content : '';
	if (content === '') {
		return;
	}

	const wrapper = document.createElement('div');
	wrapper.className = `blakol-cfw-form__field blakol-cfw-form__field--html`;
	wrapper.setAttribute('data-field-key', field.key);

	const block = document.createElement('div');
	block.className = 'blakol-cfw-form__html';
	block.appendChild(scrub(content));

	wrapper.appendChild(block);
	container.appendChild(wrapper);
});
