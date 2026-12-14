/**
 * A small drag-to-reorder hook built on native HTML5 drag and drop, used by
 * the field list and the choice-field options editor.
 *
 * Spread `getItemProps(index)` onto each row and `getHandleProps(index)`
 * onto that row's ⠿ grip. After a drop it calls `onReorder(newOrder)` with
 * the reordered keys.
 *
 * The grip is the drag source, never the row: rows contain text inputs, and
 * in Firefox `draggable="true"` on an ancestor stops text selection inside
 * them.
 */

import { useRef, useState } from '@wordpress/element';

/** Props for the row: a drop target, not a drag source. */
export interface DragItemProps {
	onDragOver: (e: React.DragEvent) => void;
	onDrop: (e: React.DragEvent) => void;
	onDragEnd: () => void;
	'data-cfw-dragging': boolean;
	/** Marks the row so the grip can find it for the drag ghost. */
	'data-cfw-drag-row': true;
}

/** Props for the ⠿ grip, the element that starts a drag. */
export interface DragHandleProps {
	draggable: true;
	onDragStart: (e: React.DragEvent) => void;
}

export interface UseDragReorder {
	/** Index currently being dragged, or null. */
	draggingIndex: number | null;
	/** Index currently hovered as a drop target, or null. */
	overIndex: number | null;
	/** Props to spread on each row. */
	getItemProps: (index: number) => DragItemProps;
	/** Props to spread on that row's grip. */
	getHandleProps: (index: number) => DragHandleProps;
}

/**
 * @param keys      Stable ids in current order (one per row).
 * @param onReorder Called with the new key order after a drop.
 */
export function useDragReorder(
	keys: string[],
	onReorder: (newOrder: string[]) => void
): UseDragReorder {
	const [draggingIndex, setDraggingIndex] = useState<number | null>(null);
	const [overIndex, setOverIndex] = useState<number | null>(null);
	// Keep the live source index in a ref so the drop handler reads the
	// latest value even though it closes over render-time state.
	const fromRef = useRef<number | null>(null);

	const getHandleProps = (index: number): DragHandleProps => ({
		draggable: true,
		onDragStart: (e: React.DragEvent) => {
			fromRef.current = index;
			setDraggingIndex(index);
			// Required for Firefox to start the drag at all.
			e.dataTransfer.effectAllowed = 'move';
			// Use the whole row as the drag image instead of the bare grip.
			const row = (e.currentTarget as HTMLElement).closest(
				'[data-cfw-drag-row]'
			);
			if (row instanceof HTMLElement) {
				e.dataTransfer.setDragImage(row, 16, 16);
			}
			try {
				e.dataTransfer.setData('text/plain', String(index));
			} catch (err) {
				/* some browsers throw here; not fatal */
			}
		},
	});

	const getItemProps = (index: number): DragItemProps => ({
		'data-cfw-drag-row': true,
		onDragOver: (e: React.DragEvent) => {
			e.preventDefault();
			e.dataTransfer.dropEffect = 'move';
			if (overIndex !== index) {
				setOverIndex(index);
			}
		},
		onDrop: (e: React.DragEvent) => {
			e.preventDefault();
			const from = fromRef.current;
			const to = index;
			if (from === null || from === to) {
				setDraggingIndex(null);
				setOverIndex(null);
				return;
			}
			const next = keys.slice();
			const [moved] = next.splice(from, 1);
			next.splice(to, 0, moved);
			fromRef.current = null;
			setDraggingIndex(null);
			setOverIndex(null);
			onReorder(next);
		},
		onDragEnd: () => {
			fromRef.current = null;
			setDraggingIndex(null);
			setOverIndex(null);
		},
		'data-cfw-dragging': draggingIndex === index,
	});

	return { draggingIndex, overIndex, getItemProps, getHandleProps };
}
