/**
 * Where a field dragged in the Panel view lands.
 *
 * Over a row, its upper half means "before it" and its lower half "after
 * it"; below the list means "at the end". A drop that would leave the field
 * where it is draws no insertion line. No React or DOM here, so the ordering
 * can be unit-tested.
 */

export type DropSide = 'before' | 'after';

/**
 * Which half of a row the pointer is over.
 *
 * @param clientY   Pointer Y.
 * @param rowTop    The row's top edge (same coordinates).
 * @param rowHeight The row's height.
 * @return "before" for the upper half, "after" for the lower.
 */
export function sideOf(
	clientY: number,
	rowTop: number,
	rowHeight: number
): DropSide {
	return clientY < rowTop + rowHeight / 2 ? 'before' : 'after';
}

/**
 * The field a drop on one side of a row inserts before (the row itself or
 * the next one), or null for the end of the section.
 *
 * @param sectionIds The section's top-level field ids, in display order.
 * @param rowId      The row under the pointer.
 * @param side       Which side of it.
 * @return The id to insert before, or null = end.
 */
export function insertBefore(
	sectionIds: string[],
	rowId: string,
	side: DropSide
): string | null {
	if ('before' === side) {
		return rowId;
	}
	const at = sectionIds.indexOf(rowId);
	return at < 0 ? null : (sectionIds[at + 1] ?? null);
}

/**
 * Whether inserting the dragged field before `beforeId` would leave it where
 * it is, that is, right before or after itself in the same section.
 *
 * @param sectionIds The target section's top-level field ids.
 * @param draggedId  The field being dragged.
 * @param beforeId   Insert before this id, or null = end.
 * @return True when the drop changes nothing.
 */
export function isNoopDrop(
	sectionIds: string[],
	draggedId: string | null,
	beforeId: string | null
): boolean {
	const from = draggedId === null ? -1 : sectionIds.indexOf(draggedId);
	if (from < 0) {
		return false; // from another section, so always a move
	}
	const to =
		beforeId === null ? sectionIds.length : sectionIds.indexOf(beforeId);
	return to === from || to === from + 1;
}

/**
 * An order with `moved` taken out and put back before `beforeId` (or at the
 * end when null, or when `beforeId` is not in the order).
 *
 * @param order    Ids in their current order.
 * @param moved    The id to move.
 * @param beforeId Insert before this id, or null = end.
 * @return The new order.
 */
export function moveBefore(
	order: string[],
	moved: string,
	beforeId: string | null
): string[] {
	const next = order.filter((id) => id !== moved);
	const at = beforeId === null ? -1 : next.indexOf(beforeId);
	next.splice(at < 0 ? next.length : at, 0, moved);
	return next;
}
