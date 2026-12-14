/**
 * The dialog shown when another window holds the FORM's edit lock.
 *
 *   - Locked (this window opened a FORM someone is editing): who it is, a
 *     warning when their window has unsaved changes that a takeover would
 *     lose, and the choice of Back to FORMs or Take over.
 *   - Lost (another window took the FORM over): who did, that unsaved
 *     changes here were not saved, and Back to FORMs.
 *
 * Neither closes on Escape or a click outside, since this window may not
 * save the FORM behind it. The lock is per window, so the same admin in
 * another window is named as "another window of yours".
 */

import { Button, Modal, Notice } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';

import type { FormLockState } from '../formLock';

interface Props {
	lock: FormLockState;
	/** Leave for the FORMs list (no "unsaved changes" question). */
	onBack: () => void;
}

export function FormLockDialog({ lock, onBack }: Props): JSX.Element | null {
	const { status, holder } = lock;
	if ('locked' !== status && 'lost' !== status) {
		return null;
	}

	const noop = (): void => {
		/* not dismissible: Back or Take over */
	};

	if ('lost' === status) {
		return (
			<Modal
				title={__('Editing was taken over', 'blakol-configurator')}
				onRequestClose={noop}
				isDismissible={false}
				shouldCloseOnEsc={false}
				shouldCloseOnClickOutside={false}
				className="blakol-cfw-lock-dialog"
			>
				<p>
					{holder?.self
						? __(
								'You took this FORM over in another window, so this window can no longer save it.',
								'blakol-configurator'
							)
						: sprintf(
								/* translators: %s: the name of the user who took the FORM over. */
								__(
									'%s took over editing this FORM, so this window can no longer save it.',
									'blakol-configurator'
								),
								holder?.name ??
									__('Another user', 'blakol-configurator')
							)}
				</p>
				<p>
					{__(
						'Changes you had not saved in this window were not saved.',
						'blakol-configurator'
					)}
				</p>
				<div className="blakol-cfw-lock-dialog__actions">
					<Button variant="primary" onClick={onBack}>
						{__('Back to FORMs', 'blakol-configurator')}
					</Button>
				</div>
			</Modal>
		);
	}

	return (
		<Modal
			title={__('This FORM is being edited', 'blakol-configurator')}
			onRequestClose={noop}
			isDismissible={false}
			shouldCloseOnEsc={false}
			shouldCloseOnClickOutside={false}
			className="blakol-cfw-lock-dialog"
		>
			<p>
				{holder?.self
					? __(
							'You have this FORM open in another window. Only one window can edit a FORM at a time.',
							'blakol-configurator'
						)
					: sprintf(
							/* translators: %s: the name of the user editing the FORM. */
							__(
								'%s is editing this FORM right now. Only one person can edit a FORM at a time.',
								'blakol-configurator'
							),
							holder?.name ??
								__('Another user', 'blakol-configurator')
						)}
			</p>
			{holder?.dirty && (
				<Notice status="warning" isDismissible={false}>
					{holder.self
						? __(
								'That window has unsaved changes. If you take over here, they will be lost.',
								'blakol-configurator'
							)
						: sprintf(
								/* translators: %s: the name of the user editing the FORM. */
								__(
									'%s has unsaved changes. If you take over, those changes will be lost.',
									'blakol-configurator'
								),
								holder.name
							)}
				</Notice>
			)}
			<p>
				{__(
					'You can also wait here: the FORM opens by itself as soon as it is free.',
					'blakol-configurator'
				)}
			</p>
			<div className="blakol-cfw-lock-dialog__actions">
				<Button variant="secondary" onClick={onBack}>
					{__('Back to FORMs', 'blakol-configurator')}
				</Button>
				<Button variant="primary" onClick={lock.takeOver}>
					{__('Take over', 'blakol-configurator')}
				</Button>
			</div>
		</Modal>
	);
}
