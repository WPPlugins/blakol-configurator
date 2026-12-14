/**
 * Content editor for the `html` field type.
 *
 * Mounts TinyMCE when WP's classic editor (`window.wp.editor`, enqueued by
 * `BuilderPage` with `wp_enqueue_editor()`) is available, otherwise a plain
 * `TextareaControl`. The server runs the content through `wp_kses_post()`
 * and the frontend cleans it again; this editor is not the safety check.
 */

import { TextareaControl } from '@wordpress/components';
import { useEffect, useRef, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';

interface HtmlContentEditorProps {
	value: string;
	onChange: (html: string) => void;
}

interface WpEditor {
	initialize: (id: string, settings: Record<string, unknown>) => void;
	remove: (id: string) => void;
}
interface TinyMce {
	get: (id: string) => {
		on: (ev: string, cb: () => void) => void;
		getContent: () => string;
	} | null;
}

export function HtmlContentEditor({
	value,
	onChange,
}: HtmlContentEditorProps): JSX.Element {
	const wpEditor = (window as unknown as { wp?: { editor?: WpEditor } }).wp
		?.editor;

	// One stable id per mounted editor instance.
	const idRef = useRef(
		`blakol-cfw-html-${Math.random().toString(36).slice(2)}`
	);
	const onChangeRef = useRef(onChange);
	onChangeRef.current = onChange;
	const [usingTiny] = useState<boolean>(
		Boolean(wpEditor && typeof wpEditor.initialize === 'function')
	);

	useEffect(() => {
		if (!usingTiny || !wpEditor) {
			return undefined;
		}
		const id = idRef.current;
		wpEditor.initialize(id, {
			tinymce: {
				wpautop: true,
				toolbar1: 'bold,italic,bullist,numlist,link,unlink,undo,redo',
				setup: (ed: {
					on: (ev: string, cb: () => void) => void;
					getContent: () => string;
				}) => {
					const push = (): void =>
						onChangeRef.current(ed.getContent());
					ed.on('change', push);
					ed.on('keyup', push);
					ed.on('input', push);
				},
			},
			quicktags: true,
			mediaButtons: false,
		});

		return () => {
			// Pick up Text-mode (quicktags) edits the TinyMCE `setup` hook
			// cannot see, then remove the instance.
			const ta = document.getElementById(
				id
			) as HTMLTextAreaElement | null;
			const tiny = (window as unknown as { tinymce?: TinyMce }).tinymce;
			const inst = tiny ? tiny.get(id) : null;
			if (inst) {
				onChangeRef.current(inst.getContent());
			} else if (ta) {
				onChangeRef.current(ta.value);
			}
			try {
				wpEditor.remove(id);
			} catch (e) {
				/* already gone; non-fatal */
			}
		};
		// Mount and unmount only; TinyMCE owns its DOM after init.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	if (!usingTiny) {
		return (
			<TextareaControl
				label={__('Content', 'blakol-configurator')}
				help={__(
					'Type text or paste HTML. Scripts and unknown tags are removed when you save.',
					'blakol-configurator'
				)}
				value={value}
				onChange={onChange}
				rows={6}
				__nextHasNoMarginBottom
			/>
		);
	}

	return (
		<div className="blakol-cfw-html-editor">
			{/* The editor opens on the Visual tab, where pasted HTML is
			    escaped, so the heading avoids "HTML" and the help line below
			    says to paste markup in the Code tab. */}
			<span className="blakol-cfw-html-editor__label">
				{__('Content', 'blakol-configurator')}
			</span>
			{/* TinyMCE replaces this textarea in place on initialize. */}
			<textarea
				id={idRef.current}
				defaultValue={value}
				rows={6}
				className="blakol-cfw-html-editor__textarea"
			/>
			<p className="blakol-cfw-html-editor__help">
				{__(
					'Use the Code tab to paste HTML — typing it into Visual shows the tags instead of applying them. Scripts and unknown tags are removed when you save.',
					'blakol-configurator'
				)}
			</p>
		</div>
	);
}

export default HtmlContentEditor;
