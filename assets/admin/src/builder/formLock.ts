/**
 * The FORM edit lock on the builder side: one builder window edits a FORM
 * at a time.
 *
 * The builder saves the whole FORM, so a second window's Save would replace
 * this one's work. The window asks for the lock on opening, refreshes it
 * every {@link REFRESH_MS} (sending whether it has unsaved changes, so a
 * window taking over can warn about them) and releases it when it leaves.
 * The server (`Forms\FormLock`) lets a lock lapse when a window stops
 * refreshing it.
 *
 * The lock is per window, not per user, so the same admin in a second tab
 * is locked out too. Switching between the Flow and Panel views reloads the
 * page; {@link FormLockState.handOff} passes the window id to the next page
 * through `sessionStorage`, which that page takes and removes. A duplicated
 * tab copies `sessionStorage` but does not inherit the id.
 *
 * Requests from the next page can reach the server before the release does.
 * A window that leaves therefore records its id ({@link leftLockWindows});
 * the FORMs list and the next claim send those ids, and the server ignores
 * their locks for this tab.
 *
 * States: `pending` (asking), `held` (this window edits), `locked` (another
 * window holds it; the dialog offers Back or Take over, and the lock is
 * taken automatically once the other window lets go; either way the page
 * reloads so it edits the latest saved FORM), `lost` (another window took
 * it over; only Back is left).
 */

import apiFetch from '@wordpress/api-fetch';
import { useCallback, useEffect, useRef, useState } from '@wordpress/element';

import type { FormLockHolder } from './types';

/** How often the window refreshes its lock (the server keeps one 150 s). */
export const REFRESH_MS = 15000;

/**
 * Where a reloading window leaves its id for the next page.
 *
 * @param formId FORM id.
 */
function handOffKey(formId: number): string {
	return `blakolCfwLockWindow:${formId}`;
}

/** Where this tab keeps the ids of the builder windows it has left. */
const LEFT_KEY = 'blakolCfwLeftLockWindows';

/** How many left window ids the tab keeps (the server reads at most 20). */
const LEFT_MAX = 10;

/**
 * The ids of the builder windows this browser tab has left, newest last.
 * The FORMs list and the lock request send them, so a lock whose release
 * is still on the way is not treated as another window's.
 */
export function leftLockWindows(): string[] {
	try {
		const raw = window.sessionStorage.getItem(LEFT_KEY);
		const ids: unknown = raw ? JSON.parse(raw) : [];
		return Array.isArray(ids)
			? ids.filter((id): id is string => 'string' === typeof id)
			: [];
	} catch (e) {
		return [];
	}
}

/**
 * Record, or forget, that this tab has left a builder window.
 *
 * @param id   The window's id.
 * @param left Whether the window left (`false` when it is back from the
 *             page cache).
 */
function noteLeft(id: string, left: boolean): void {
	const ids = leftLockWindows().filter((other) => other !== id);
	if (left) {
		ids.push(id);
	}
	try {
		window.sessionStorage.setItem(
			LEFT_KEY,
			JSON.stringify(ids.slice(-LEFT_MAX))
		);
	} catch (e) {
		/* storage blocked: the lock lapses by itself */
	}
}

/**
 * Release a window's lock. Uses `keepalive` so the request outlives the page.
 *
 * @param formId FORM id.
 * @param id     The window's id.
 */
function sendRelease(formId: number, id: string): void {
	apiFetch({
		path: `/blakol-cfw/v1/forms/${formId}/lock?window=${encodeURIComponent(
			id
		)}`,
		method: 'DELETE',
		keepalive: true,
	} as Parameters<typeof apiFetch>[0]).catch(() => {
		/* the lock lapses by itself */
	});
}

export type FormLockStatus = 'pending' | 'held' | 'locked' | 'lost';

export interface FormLockState {
	status: FormLockStatus;
	/** Who holds the lock when this window does not. */
	holder: FormLockHolder | null;
	/** This window's id, sent with the whole-FORM save. */
	windowId: string;
	/** Take the lock from the window holding it. */
	takeOver: () => void;
	/** Before a deliberate reload: keep the lock for the next page. */
	handOff: () => void;
	/** The save was refused because another window holds the lock. */
	markLost: (holder: FormLockHolder | null) => void;
}

interface LockAnswer {
	held: boolean;
	holder: FormLockHolder | null;
	window: number;
}

/**
 * A new window id. The server runs it through `sanitize_key`, so it uses
 * only lowercase letters, digits and dashes.
 */
function newWindowId(): string {
	const c = (window as unknown as { crypto?: Crypto }).crypto;
	if (c && typeof c.randomUUID === 'function') {
		return c.randomUUID();
	}
	return `w-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

/**
 * The id a reloading window left for this page, taken once.
 *
 * @param formId FORM id.
 */
function takeHandedOverId(formId: number): string | null {
	try {
		const id = window.sessionStorage.getItem(handOffKey(formId));
		if (id) {
			window.sessionStorage.removeItem(handOffKey(formId));
			return id;
		}
	} catch (e) {
		/* storage blocked: a new id, and the old window's lock lapses */
	}
	return null;
}

/**
 * Leave this window's id for the next page and stop the release on leaving,
 * so a deliberate reload keeps the lock.
 *
 * @param formId              FORM id.
 * @param id                  This window's id.
 * @param handingOver         Set: the page is reloading on purpose.
 * @param handingOver.current Whether it is.
 */
function handOffTo(
	formId: number,
	id: string,
	handingOver: { current: boolean }
): void {
	handingOver.current = true;
	try {
		window.sessionStorage.setItem(handOffKey(formId), id);
	} catch (e) {
		/* storage blocked: the next page asks with a new id */
	}
}

/**
 * Hold the FORM's edit lock while the builder is open.
 *
 * @param formId          FORM id.
 * @param dirty           Whether this window has unsaved changes.
 * @param leaving         The view's "leaving on purpose" flag, set before the
 *                        lock's own reload so the unsaved-changes guard stays
 *                        quiet.
 * @param leaving.current Whether the view is leaving.
 */
export function useFormLock(
	formId: number,
	dirty: boolean,
	leaving?: { current: boolean }
): FormLockState {
	const windowRef = useRef<string>('');
	if ('' === windowRef.current) {
		windowRef.current = takeHandedOverId(formId) ?? newWindowId();
	}

	const [status, setStatus] = useState<FormLockStatus>('pending');
	const [holder, setHolder] = useState<FormLockHolder | null>(null);

	const statusRef = useRef<FormLockStatus>(status);
	statusRef.current = status;
	const dirtyRef = useRef(dirty);
	dirtyRef.current = dirty;
	const handingOver = useRef(false);
	// Set once this window has left (the builder closed, or the page went).
	const left = useRef(false);

	const claim = useCallback(
		async (takeover: boolean): Promise<void> => {
			const data: Record<string, unknown> = {
				window: windowRef.current,
				dirty: dirtyRef.current,
				takeover,
			};
			const others = leftLockWindows().filter(
				(id) => id !== windowRef.current
			);
			if (others.length > 0) {
				data.left = others.join(',');
			}
			try {
				const answer = (await apiFetch({
					path: `/blakol-cfw/v1/forms/${formId}/lock`,
					method: 'POST',
					data,
				})) as LockAnswer;
				if (left.current) {
					// The window left while this request was in flight: release
					// what it just took, or the lock would outlive the window.
					if (answer.held) {
						sendRelease(formId, windowRef.current);
					}
					return;
				}
				if (answer.held) {
					if ('locked' === statusRef.current) {
						// What this window loaded may be older than what the other
						// window saved, so reload while keeping the lock rather
						// than save an old copy over newer work.
						handOffTo(formId, windowRef.current, handingOver);
						if (leaving) {
							leaving.current = true;
						}
						window.location.reload();
						return;
					}
					setHolder(null);
					setStatus('held');
					return;
				}
				setHolder(answer.holder);
				// Held a moment ago means someone took it over; otherwise locked.
				setStatus(
					statusRef.current === 'held' || statusRef.current === 'lost'
						? 'lost'
						: 'locked'
				);
			} catch (e) {
				// A failed refresh changes nothing: the lock lapses only after
				// its full time, and the save is refused if another window
				// holds it meanwhile.
			}
		},
		// `leaving` is a ref: stable.
		// eslint-disable-next-line react-hooks/exhaustive-deps
		[formId]
	);

	// Ask on opening.
	useEffect(() => {
		claim(false);
	}, [claim]);

	// Refresh while held; while locked, keep asking, so the FORM opens here
	// once the other window lets go.
	useEffect(() => {
		if ('held' !== status && 'locked' !== status) {
			return undefined;
		}
		const timer = window.setInterval(() => claim(false), REFRESH_MS);
		return () => window.clearInterval(timer);
	}, [status, claim]);

	// Release on a page unload or when the builder closes inside the page,
	// and record that the window left. While still `pending` there is
	// nothing to release yet; the pending answer does it.
	useEffect(() => {
		const release = (): void => {
			if (handingOver.current || left.current) {
				return;
			}
			const was = statusRef.current;
			if ('held' !== was && 'pending' !== was) {
				return;
			}
			left.current = true;
			noteLeft(windowRef.current, true);
			if ('held' === was) {
				sendRelease(formId, windowRef.current);
			}
		};
		// Restored from the browser's page cache: the window released the
		// lock when hidden, so ask again now rather than at the next refresh.
		const restore = (e: PageTransitionEvent): void => {
			if (!e.persisted || !left.current) {
				return;
			}
			left.current = false;
			noteLeft(windowRef.current, false);
			claim(false);
		};
		// An effect re-run on a live window: it has not left.
		if (left.current) {
			left.current = false;
			noteLeft(windowRef.current, false);
		}
		window.addEventListener('pagehide', release);
		window.addEventListener('pageshow', restore);
		return () => {
			window.removeEventListener('pagehide', release);
			window.removeEventListener('pageshow', restore);
			release();
		};
	}, [formId, claim]);

	const takeOver = useCallback(() => {
		claim(true);
	}, [claim]);

	const handOff = useCallback(() => {
		handOffTo(formId, windowRef.current, handingOver);
	}, [formId]);

	const markLost = useCallback((h: FormLockHolder | null) => {
		setHolder(h);
		setStatus('lost');
	}, []);

	return {
		status,
		holder,
		windowId: windowRef.current,
		takeOver,
		handOff,
		markLost,
	};
}
