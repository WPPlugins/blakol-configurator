/**
 * Slides the rows of a list to their new places after a reorder.
 *
 * `captureRows()` records where each row stands before the new order is
 * drawn; after the render, `playRows()` moves each row back to its old place
 * and slides it home. Skipped when the system asks for reduced motion.
 */

/** How long the slide takes, in milliseconds. */
export const ROW_MOVE_MS = 260;

/** The look of a lifted row while it moves (WordPress admin blue). */
const LIFT_LIGHT: Keyframe = {
	backgroundColor: '#f0f6fc',
	borderColor: '#2271b1',
	boxShadow: '0 6px 18px rgba(34, 113, 177, 0.22)',
};

/** How long a lifted row stays lit after it lands, fading (ms). */
const LIGHT_EXTRA_MS = 600;

/** A capture: row key → its top edge on screen. */
export type RowTops = Map<string, number>;

function reducedMotion(): boolean {
	return (
		typeof window !== 'undefined' &&
		typeof window.matchMedia === 'function' &&
		window.matchMedia('(prefers-reduced-motion: reduce)').matches
	);
}

/**
 * Where every `[data-row-key]` row of `list` stands now — or null when there
 * is nothing to animate (no list, or reduced motion).
 *
 * @param list The list element.
 * @return The capture, or null.
 */
export function captureRows(list: Element | null): RowTops | null {
	if (!list || reducedMotion()) {
		return null;
	}
	const tops: RowTops = new Map();
	list.querySelectorAll<HTMLElement>('[data-row-key]').forEach((el) => {
		tops.set(
			el.getAttribute('data-row-key') as string,
			el.getBoundingClientRect().top
		);
	});
	return tops;
}

/** How `playRows()` slides the rows. */
export type PlayOptions = {
	/** Slide length in milliseconds (default `ROW_MOVE_MS`). */
	duration?: number;
	/**
	 * The key of the row the author moved. It passes over its neighbor, grows
	 * a little on the way and stays highlighted briefly after it lands.
	 */
	lift?: string | null;
};

/**
 * Slide each row of `list` from its captured place to where it is now.
 *
 * @param list    The list element.
 * @param before  What `captureRows()` returned.
 * @param options Slide length and the lifted row.
 * @return How many rows moved.
 */
export function playRows(
	list: Element | null,
	before: RowTops | null,
	options: PlayOptions = {}
): number {
	if (!list || !before) {
		return 0;
	}
	const duration = options.duration ?? ROW_MOVE_MS;
	let moved = 0;
	list.querySelectorAll<HTMLElement>('[data-row-key]').forEach((el) => {
		const key = el.getAttribute('data-row-key') ?? '';
		const old = before.get(key);
		if (undefined === old) {
			return;
		}
		const dy = old - el.getBoundingClientRect().top;
		if (Math.abs(dy) < 0.5 || typeof el.animate !== 'function') {
			return;
		}
		moved++;
		const easing = 'cubic-bezier(0.2, 0, 0, 1)';
		if (!options.lift || key !== options.lift) {
			el.animate(
				[
					{ transform: `translateY(${dy}px)` },
					{ transform: 'translateY(0px)' },
				],
				{ duration, easing }
			);
			return;
		}
		// The moved row rides above the row it passes, a little larger half-way.
		el.animate(
			[
				{ transform: `translateY(${dy}px) scale(1)`, zIndex: '2' },
				{
					transform: `translateY(${dy / 2}px) scale(1.02)`,
					zIndex: '2',
					offset: 0.5,
				},
				{ transform: 'translateY(0px) scale(1)', zIndex: '2' },
			],
			{ duration, easing }
		);
		// The highlight has no end frame, so it fades back to the row's own
		// style.
		el.animate(
			[
				{ ...LIFT_LIGHT, offset: 0 },
				{ ...LIFT_LIGHT, offset: 0.6 },
			],
			{ duration: duration + LIGHT_EXTRA_MS, easing: 'ease-out' }
		);
	});
	return moved;
}
