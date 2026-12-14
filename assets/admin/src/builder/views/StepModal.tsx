/**
 * The step editor in a wide modal: title, description, navigation label
 * and Delete step. Fields are managed elsewhere. Used by every view that
 * edits steps.
 *
 * `actions` adds buttons before the step's own (each view decides which).
 *
 * Edits go to the store as you type and the view's Save button persists.
 * OK keeps them; Cancel (also ✕, Esc and an overlay click) restores the
 * snapshot taken on open.
 */

import { Button, Modal, TextControl } from '@wordpress/components';
import { useDispatch, useSelect } from '@wordpress/data';
import { useRef } from '@wordpress/element';
import { __ } from '@wordpress/i18n';

import { STORE_NAME } from '../store';
import type { StepDraft } from '../types';

interface StepModalProps {
	/** localId of the step to edit. */
	stepLocalId: string;
	onClose: () => void;
	/** Buttons shown before the step's own, in order. */
	actions?: { label: string; onClick: () => void; disabled?: boolean }[];
}

interface StepDispatch {
	updateStepLocal: (localId: string, patch: Partial<StepDraft>) => void;
	deleteStepLocal: (localId: string) => void;
}

export function StepModal({
	stepLocalId,
	onClose,
	actions = [],
}: StepModalProps): JSX.Element | null {
	const { step } = useSelect(
		(select) => {
			const s = select(STORE_NAME) as unknown as {
				getVisibleSteps: () => StepDraft[];
			};
			return {
				step:
					s
						.getVisibleSteps()
						.find((st) => st.localId === stepLocalId) ?? null,
			};
		},
		[stepLocalId]
	);

	const { updateStepLocal, deleteStepLocal } = useDispatch(
		STORE_NAME
	) as StepDispatch;

	// Deep copy of the step as it was on open, for Cancel. The caller remounts
	// the modal for each open, so it is fresh every time.
	const snapshot = useRef<StepDraft | null>(null);
	if (step && null === snapshot.current) {
		snapshot.current = JSON.parse(JSON.stringify(step)) as StepDraft;
	}

	if (!step) {
		return null;
	}

	const title = step.title || __('Edit step', 'blakol-configurator');

	const handleCancel = (): void => {
		if (snapshot.current) {
			updateStepLocal(snapshot.current.localId, snapshot.current);
		}
		onClose();
	};

	return (
		<Modal
			title={title}
			onRequestClose={handleCancel}
			className="blakol-cfw-modal blakol-cfw-modal--step"
		>
			<div className="blakol-cfw-modal__body">
				<TextControl
					label={__('Step title', 'blakol-configurator')}
					value={step.title}
					onChange={(v: string) =>
						updateStepLocal(step.localId, { title: v })
					}
					__next40pxDefaultSize
					__nextHasNoMarginBottom
				/>
				<TextControl
					label={__('Description', 'blakol-configurator')}
					value={step.description}
					onChange={(v: string) =>
						updateStepLocal(step.localId, { description: v })
					}
					__next40pxDefaultSize
					__nextHasNoMarginBottom
				/>
				<TextControl
					label={__('Navigation label', 'blakol-configurator')}
					value={step.navLabel}
					onChange={(v: string) =>
						updateStepLocal(step.localId, { navLabel: v })
					}
					help={__(
						'Short label for the step’s tab (e.g. “Type”). Falls back to the step title when empty.',
						'blakol-configurator'
					)}
					__next40pxDefaultSize
					__nextHasNoMarginBottom
				/>

				<div className="blakol-cfw-modal__actions">
					{actions.map((action) => (
						<Button
							key={action.label}
							variant="secondary"
							onClick={action.onClick}
							disabled={action.disabled}
						>
							{action.label}
						</Button>
					))}
					<Button
						variant="tertiary"
						isDestructive
						onClick={() => {
							deleteStepLocal(step.localId);
							onClose();
						}}
					>
						{__('Delete step', 'blakol-configurator')}
					</Button>
				</div>
			</div>

			<div className="blakol-cfw-modal__footer">
				<Button variant="tertiary" onClick={handleCancel}>
					{__('Cancel', 'blakol-configurator')}
				</Button>
				<Button variant="primary" onClick={onClose}>
					{__('OK', 'blakol-configurator')}
				</Button>
			</div>
		</Modal>
	);
}

export default StepModal;
