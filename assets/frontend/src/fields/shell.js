/**
 * Shared DOM shell builder for the built-in field handlers.
 *
 * Every built-in handler wraps its input in the same `.blakol-cfw-form__field`
 * container with a label, an input slot and optional help text, so the
 * handlers only build the input itself.
 *
 * Output when the field type has no template:
 *
 * ```html
 * <div class="blakol-cfw-form__field blakol-cfw-form__field--<type>"
 *      data-field-key="<key>">
 *   <label class="blakol-cfw-form__label" for="blakol-cfw-field-<key>-<formId>">
 *     <span class="blakol-cfw-form__label-text">Label</span>
 *     <span class="blakol-cfw-form__required">*</span> (when required)
 *   </label>
 *   <!-- input goes here -->
 *   <p class="blakol-cfw-form__help">Help text</p> (when present)
 * </div>
 * ```
 *
 * When a field type has a template (`templates/frontend/fields/<type>.html`,
 * shipped or overridden by the theme, delivered in
 * `form.fieldTemplates[type]`), `buildShell` fills that markup instead and
 * returns its `[data-blakol-cfw-slot="input"]` node as `inputSlot`. Without a
 * usable template, `inputSlot` is the wrapper and the structure above is
 * built.
 *
 * Ids use `<key>-<formId>` so two FORMs on one product page cannot collide.
 */

import { interpolate } from '../templates/interpolate';
import { fieldWidthClasses } from './optionExtras';

/** Visually-hidden modifier for a label whose field has "Show label" off. */
const LABEL_SR_ONLY = 'blakol-cfw-form__label--sr-only';

/**
 * Build the wrapper and label. Returns the wrapper, the id for the input
 * control, the help id (when there is help text) and `inputSlot`, the node
 * the handler renders its input into.
 *
 * `labelId` is set for fields whose answer is a group of controls
 * ({@link GROUP_TYPES}); the caption is not a `<label>`, and the handler
 * names its group with this id (`aria-labelledby`). Null otherwise.
 *
 * @param {Object}                 field Compiled field payload.
 * @param {import('../Form').Form} form  Owning Form (unique input id + templates).
 * @return {{ wrapper: HTMLElement, inputId: string, helpId: string|null, inputSlot: HTMLElement, labelId: string|null }} Shell parts.
 */
export function buildShell(field, form) {
	const inputId = `blakol-cfw-field-${field.key}-${form.formId}`;
	const helpId = field.helpText ? `${inputId}-help` : null;
	const isGroup = GROUP_TYPES.indexOf(field.type) !== -1;

	const templated = buildFromTemplate(field, form, inputId, helpId);
	if (templated) {
		applyFieldWidth(templated.wrapper, field);
		return {
			...templated,
			labelId: isGroup
				? captionForGroup(templated.wrapper, inputId)
				: null,
		};
	}

	const wrapper = document.createElement('div');
	wrapper.className = `blakol-cfw-form__field blakol-cfw-form__field--${field.type}`;
	wrapper.setAttribute('data-field-key', field.key);
	applyFieldWidth(wrapper, field);

	if (field.label) {
		// A group's caption names the group, not one control (see
		// GROUP_TYPES), so it is a plain element with an id.
		const label = document.createElement(isGroup ? 'span' : 'label');
		label.className = 'blakol-cfw-form__label';
		// With "Show label" off, the label is only visually hidden so the
		// field keeps its accessible name.
		if (field.showLabel === false) {
			label.classList.add(LABEL_SR_ONLY);
		}
		if (isGroup) {
			label.id = `${inputId}-label`;
		} else {
			label.htmlFor = inputId;
		}

		const labelText = document.createElement('span');
		labelText.className = 'blakol-cfw-form__label-text';
		labelText.textContent = field.label;
		label.appendChild(labelText);

		if (field.isRequired) {
			const requiredMark = document.createElement('span');
			requiredMark.className = 'blakol-cfw-form__required';
			requiredMark.setAttribute('aria-hidden', 'true');
			requiredMark.textContent = ' *';
			label.appendChild(requiredMark);
		}

		wrapper.appendChild(label);
	}

	return {
		wrapper,
		inputId,
		helpId,
		inputSlot: wrapper,
		labelId: isGroup && field.label ? `${inputId}-label` : null,
	};
}

/**
 * Field types whose answer is a group of controls, so no single control has
 * the field's id. A `<label for>` would point at nothing, so their caption is
 * a plain element with its own id that the group references for its
 * accessible name. Another bundle adds its types with {@link addGroupType}.
 *
 * @type {string[]}
 */
export const GROUP_TYPES = ['radio', 'checkbox_group'];

/**
 * Mark a field type as a group of controls ({@link GROUP_TYPES}).
 *
 * @param {string} type Field type id.
 * @return {void}
 */
export function addGroupType(type) {
	if (
		typeof type === 'string' &&
		'' !== type &&
		!GROUP_TYPES.includes(type)
	) {
		GROUP_TYPES.push(type);
	}
}

/**
 * Turn a templated field's `<label for>` caption into a group caption: a
 * `<span>` with the same attributes (except `for`) and contents, plus an id.
 * The theme's markup is converted rather than rebuilt.
 *
 * @param {HTMLElement} wrapper The templated field wrapper.
 * @param {string}      inputId The field's id.
 * @return {string|null} The caption's id, or null when there is no caption.
 */
function captionForGroup(wrapper, inputId) {
	const label = wrapper.querySelector('[data-blakol-cfw-label]');
	if (!label) {
		return null;
	}
	let caption = label;
	if (label.tagName === 'LABEL') {
		caption = document.createElement('span');
		Array.prototype.forEach.call(label.attributes, (attr) => {
			if (attr.name !== 'for') {
				caption.setAttribute(attr.name, attr.value);
			}
		});
		while (label.firstChild) {
			caption.appendChild(label.firstChild);
		}
		label.parentNode.replaceChild(caption, label);
	}
	caption.id = `${inputId}-label`;
	return caption.id;
}

/**
 * Add the width classes to the field wrapper when the field has a
 * `config.layout_width`; without one it stays full width.
 *
 * @param {HTMLElement} wrapper Field wrapper element.
 * @param {Object}      field   Compiled field payload.
 */
function applyFieldWidth(wrapper, field) {
	const cfg =
		field.config && typeof field.config === 'object' ? field.config : {};
	fieldWidthClasses(cfg.layout_width).forEach((c) =>
		wrapper.classList.add(c)
	);
}

/**
 * Build a field's wrapper from its per-type template, when one is present.
 *
 * Fills the template (label, description and required mark, escaped by the
 * engine), removes the optional nodes the field does not need, and returns
 * the `input` slot. Returns `null`, so the caller builds the default shell,
 * when there is no template, the markup is empty or unparseable, or the
 * `[data-blakol-cfw-slot="input"]` hook is missing.
 *
 * @param {Object}                 field   Compiled field payload.
 * @param {import('../Form').Form} form    Owning Form.
 * @param {string}                 inputId Unique input id.
 * @param {string|null}            helpId  Help id (when help text is present).
 * @return {{ wrapper: HTMLElement, inputId: string, helpId: string|null, inputSlot: HTMLElement }|null} Shell parts, or null.
 */
function buildFromTemplate(field, form, inputId, helpId) {
	const templates = form && form.fieldTemplates;
	const raw =
		templates && typeof templates === 'object' ? templates[field.type] : '';
	if (typeof raw !== 'string' || raw === '') {
		return null;
	}

	const data = {
		label: field.label || '',
		description: field.helpText || '',
		type: field.type,
		key: field.key,
		inputId,
		helpId: helpId || '',
		required: field.isRequired ? '1' : '',
	};

	const holder = document.createElement('template');
	holder.innerHTML = interpolate(raw, data).trim();
	const wrapper = holder.content.firstElementChild;
	if (!wrapper) {
		return null;
	}

	const inputSlot = wrapper.querySelector('[data-blakol-cfw-slot="input"]');
	if (!inputSlot) {
		// No input hook: fall back to the built-in shell.
		return null;
	}

	// Remove the optional nodes the field does not use, as the built-in
	// shell omits them.
	if (!field.label) {
		removeHook(wrapper, '[data-blakol-cfw-label]');
	} else if (field.showLabel === false) {
		// "Show label" off: keep the label for screen readers, hidden visually.
		const labelHook = wrapper.querySelector('[data-blakol-cfw-label]');
		if (labelHook) {
			labelHook.classList.add(LABEL_SR_ONLY);
		}
	}
	if (!field.isRequired) {
		removeHook(wrapper, '[data-blakol-cfw-required]');
	}
	if (!field.helpText) {
		removeHook(wrapper, '[data-blakol-cfw-help]');
	}

	return { wrapper, inputId, helpId, inputSlot };
}

/**
 * Remove the first element matching `selector` under `wrapper`, if any.
 *
 * @param {HTMLElement} wrapper  Field wrapper.
 * @param {string}      selector Hook selector.
 */
function removeHook(wrapper, selector) {
	const el = wrapper.querySelector(selector);
	if (el) {
		el.remove();
	}
}

/**
 * Append a `<p class="blakol-cfw-form__help">` after the input. Does nothing
 * when there is no `field.helpText`, or when the template already rendered a
 * help node.
 *
 * @param {HTMLElement} wrapper Field wrapper element.
 * @param {Object}      field   Compiled field payload.
 * @param {string|null} helpId  Id used by `aria-describedby` on the input (set by buildShell).
 */
export function appendHelp(wrapper, field, helpId) {
	if (!field.helpText || !helpId) {
		return;
	}
	if (wrapper.querySelector('.blakol-cfw-form__help')) {
		// The template already has a help node.
		return;
	}
	const help = document.createElement('p');
	help.className = 'blakol-cfw-form__help';
	help.id = helpId;
	help.textContent = field.helpText;
	wrapper.appendChild(help);
}
