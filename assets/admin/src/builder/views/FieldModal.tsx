/**
 * The field editor (`FieldConfigPanel`) in a wide modal.
 *
 * The editor writes to the store as you type; the surface's Save button
 * persists. OK keeps the edits and closes. Cancel (also the corner ✕, Esc
 * and an overlay click) restores the snapshot taken on open, or deletes the
 * field when it was created for this modal. Enter in a one-line box means
 * OK and on a switch flips it (rule in `modalEnter.ts`). The panel's own ✕
 * is hidden here by CSS.
 */

import { Button, Modal } from '@wordpress/components';
import { useDispatch, useSelect } from '@wordpress/data';
import { useRef } from '@wordpress/element';
import { __ } from '@wordpress/i18n';

import type { FieldReferences } from '../conditionRefs';
import { confirmFieldDelete } from '../confirmFieldDelete';
import { enterAction } from '../modalEnter';
import { STORE_NAME } from '../store';
import type { FieldDraft } from '../types';
import { FieldConfigPanel } from './fields/FieldConfigPanel';

interface FieldModalProps {
	/** localId of the field to edit. */
	fieldLocalId: string;
	/**
	 * The field was created for this modal (the panel's "Add field" adds a
	 * draft, then opens it here), so Cancel deletes it instead of restoring an
	 * empty field. Defaults to false.
	 */
	isNew?: boolean;
	onClose: () => void;
}

interface FieldDispatch {
	updateFieldLocal: (localId: string, patch: Partial<FieldDraft>) => void;
	deleteFieldLocal: (localId: string) => void;
	repointFieldKey: (fromKey: string, toKey: string) => void;
}

export function FieldModal({
	fieldLocalId,
	isNew = false,
	onClose,
}: FieldModalProps): JSX.Element | null {
	const { field, references } = useSelect(
		(select) => {
			const s = select(STORE_NAME) as unknown as {
				getVisibleFields: () => FieldDraft[];
				getFieldReferences: (localId: string) => FieldReferences;
			};
			return {
				field:
					s
						.getVisibleFields()
						.find((f) => f.localId === fieldLocalId) ?? null,
				// Rules that read this field, which Delete warns about.
				references: s.getFieldReferences(fieldLocalId),
			};
		},
		[fieldLocalId]
	);

	const { updateFieldLocal, deleteFieldLocal, repointFieldKey } = useDispatch(
		STORE_NAME
	) as FieldDispatch;

	// Deep copy of the field as it was on open, for Cancel. Taken once; the
	// caller remounts the modal for each open, so it is fresh every time.
	const snapshot = useRef<FieldDraft | null>(null);
	if (field && null === snapshot.current) {
		snapshot.current = JSON.parse(JSON.stringify(field)) as FieldDraft;
	}

	// The field vanished (deleted elsewhere) — close rather than render empty.
	if (!field) {
		return null;
	}

	const title =
		field.label || field.key || __('Edit field', 'blakol-configurator');

	// Cancel: merge the snapshot back over the live draft, then close. A field
	// created for this modal is removed instead.
	const handleCancel = (): void => {
		if (isNew) {
			deleteFieldLocal(fieldLocalId);
			onClose();
			return;
		}
		if (snapshot.current) {
			updateFieldLocal(snapshot.current.localId, snapshot.current);
		}
		onClose();
	};

	// OK: keep the edits and, if the key changed, point every rule that read
	// the old key at the new one. Done once on close, not per keystroke, since
	// a half-typed key can match another field's and the two could not be
	// told apart afterwards.
	const handleOk = (): void => {
		const wasKey = snapshot.current ? snapshot.current.key : '';
		if ('' !== wasKey && wasKey !== field.key) {
			repointFieldKey(wasKey, field.key);
		}
		onClose();
	};

	// Enter: OK from a one-line box, flip a switch, else the element's own.
	const handleKeyDown = (e: React.KeyboardEvent): void => {
		if (
			'Enter' !== e.key ||
			e.shiftKey ||
			e.ctrlKey ||
			e.altKey ||
			e.metaKey ||
			e.nativeEvent.isComposing ||
			e.defaultPrevented
		) {
			return;
		}
		const action = enterAction(e.target);
		if ('toggle' === action) {
			e.preventDefault();
			(e.target as HTMLInputElement).click();
		} else if ('ok' === action) {
			e.preventDefault();
			handleOk();
		}
	};

	return (
		<Modal
			title={title}
			onRequestClose={handleCancel}
			className="blakol-cfw-modal blakol-cfw-modal--field"
		>
			{/* Catches Enter bubbling up from the editor's controls; the
			    controls themselves stay the keyboard targets. */}
			{/* eslint-disable-next-line jsx-a11y/no-static-element-interactions */}
			<div onKeyDown={handleKeyDown}>
				<FieldConfigPanel
					field={field}
					onPatch={(patch) => updateFieldLocal(field.localId, patch)}
					onClose={handleCancel}
					onDelete={() => {
						if (
							!confirmFieldDelete(
								field.type === 'section',
								references
							)
						) {
							return;
						}
						deleteFieldLocal(field.localId);
						onClose();
					}}
				/>
				<div className="blakol-cfw-modal__footer">
					<Button variant="tertiary" onClick={handleCancel}>
						{__('Cancel', 'blakol-configurator')}
					</Button>
					<Button variant="primary" onClick={handleOk}>
						{__('OK', 'blakol-configurator')}
					</Button>
				</div>
			</div>
		</Modal>
	);
}

export default FieldModal;
