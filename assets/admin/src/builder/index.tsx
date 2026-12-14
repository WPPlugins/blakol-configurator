/**
 * Admin builder entry: mounts the React app into the
 * `<div id="blakol-cfw-builder-root">` that `Admin\BuilderPage` prints.
 *
 * Uses `createRoot` when `@wordpress/element` provides it and falls back to
 * the legacy `render` otherwise.
 */

import * as wpElement from '@wordpress/element';

import { App } from './App';

// Side-effect import: registers the `blakol/cfw` Redux store.
import './store';
import { otherBuilderView } from './registry';

// DataViews' stylesheet for the FORM list table, loaded before builder.css
// so the overrides there win. Both end up in the extracted `builder.css`.
import './dataviews.css';

// The panel builder's own styles (Fields & Steps list, field and step modals).
import './builder.css';

const container = document.getElementById('blakol-cfw-builder-root');

if (container) {
	// Another builder view (`setOtherBuilderView()`) may take this page
	// load, and then mounts the root itself, or ask for a screen of its own.
	const other = otherBuilderView();
	const stranded = other ? other.strandedScreen() : null;
	let node: JSX.Element | null = null;
	if (stranded) {
		node = stranded;
	} else if (!other || !other.mountsHere()) {
		node = <App />;
	}

	if (node) {
		// React 18 root API, when available.
		const maybeCreateRoot = (
			wpElement as unknown as {
				createRoot?: (target: Element) => {
					render: (node: unknown) => void;
				};
			}
		).createRoot;

		if (typeof maybeCreateRoot === 'function') {
			maybeCreateRoot(container).render(node);
		} else {
			// React 17 fallback through the legacy `render` export. The
			// `capability` strand screen also renders through this path.
			const legacyRender = (
				wpElement as unknown as {
					render?: (node: unknown, target: Element) => void;
				}
			).render;
			legacyRender?.(node, container);
		}
	}
}
