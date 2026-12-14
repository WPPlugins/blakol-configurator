/**
 * A minimal client-side router for the admin builder, driven by the URL
 * query string and kept in sync through a `popstate` listener.
 *
 * URL conventions:
 *
 *   ?page=blakol-cfw                     → list (default)
 *   ?page=blakol-cfw&view=list           → list (explicit)
 *   ?page=blakol-cfw&view=edit&form_id=N → edit a single FORM
 *
 * Callers that want to navigate use `window.history.pushState` (or
 * the small helper in `views/FormsList.tsx`) and dispatch a
 * `popstate` event so this hook re-reads the URL.
 */

import { useEffect, useState } from '@wordpress/element';

export type AdminRoute = { view: 'list' } | { view: 'edit'; formId: number };

/**
 * Read the current URL and translate it into the typed route shape.
 * Defaults to list view.
 *
 * @return Current route.
 */
function parseRoute(): AdminRoute {
	const params = new URLSearchParams(window.location.search);
	const view = params.get('view');

	if (view === 'edit') {
		const formId = Number(params.get('form_id'));
		if (Number.isFinite(formId) && formId > 0) {
			return { view: 'edit', formId };
		}
		// An edit URL without a valid form_id falls back to the list.
		return { view: 'list' };
	}

	return { view: 'list' };
}

/**
 * React hook returning the current admin route.
 *
 * @return Live route value; re-renders on URL changes.
 */
export function useRoute(): AdminRoute {
	const [route, setRoute] = useState<AdminRoute>(() => parseRoute());

	useEffect(() => {
		const handler = (): void => {
			setRoute(parseRoute());
		};
		window.addEventListener('popstate', handler);
		return () => {
			window.removeEventListener('popstate', handler);
		};
	}, []);

	return route;
}
