/**
 * The "New FORM" dialog: name, slug (follows the name until edited) and
 * display mode. On success the caller opens the new FORM; on error the
 * message is shown in the dialog.
 */

import {
	Button,
	Modal,
	Notice,
	SelectControl,
	TextControl,
} from '@wordpress/components';
import { useDispatch, useSelect } from '@wordpress/data';
import { useEffect, useMemo, useRef, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';

import { createDisplayModes } from '../displayModes';
import {
	STORE_NAME,
	type CreateFormPayload,
	type CreateFormResult,
} from '../store';
import type { FormSummary } from '../types';

interface CreateFormModalProps {
	onClose: () => void;
	onCreated: (form: FormSummary) => void;
}

/**
 * Slugify a string roughly the way `sanitize_title()` does on the server.
 * The server sanitizes again, so this only needs to be close.
 *
 * @param value Raw input string.
 */
function slugify(value: string): string {
	return (
		value
			.toLowerCase()
			.normalize('NFKD')
			// Strip combining diacritical marks (U+0300–U+036F) so accented
			// characters reduce to their base letter (`café` → `cafe`).
			.replace(/[̀-ͯ]/g, '')
			.replace(/[^a-z0-9\s-]/g, '')
			.trim()
			.replace(/\s+/g, '-')
			.replace(/-+/g, '-')
	);
}

/**
 * The mode the picker opens on: the Options Panel default when it is
 * offered, otherwise the first offered mode.
 *
 * The picker's value is always sent with the create request, so this is
 * where the panel default takes effect.
 *
 * @param panelDefault The panel's default display mode, when the boot has one.
 */
function seedDisplayMode(
	panelDefault: FormSummary['displayMode'] | undefined
): FormSummary['displayMode'] {
	const offered = createDisplayModes().map((o) => o.value);
	if (panelDefault && offered.includes(panelDefault)) {
		return panelDefault;
	}
	return offered[0] ?? 'embedded';
}

export function CreateFormModal({
	onClose,
	onCreated,
}: CreateFormModalProps): JSX.Element {
	const panelDefaultMode = useSelect((select) => {
		const store = select(STORE_NAME) as {
			getBoot?: () => { defaultDisplayMode?: FormSummary['displayMode'] };
		};
		return store.getBoot?.().defaultDisplayMode;
	}, []);

	const { createForm } = useDispatch(STORE_NAME) as {
		createForm: (payload: CreateFormPayload) => Promise<CreateFormResult>;
	};

	const [name, setName] = useState('');
	const [slug, setSlug] = useState('');
	// Always start on an offered mode, so the picker never shows a value
	// missing from its own options.
	const [displayMode, setDisplayMode] = useState<FormSummary['displayMode']>(
		() => seedDisplayMode(panelDefaultMode)
	);
	const [error, setError] = useState<string | null>(null);
	const [submitting, setSubmitting] = useState(false);

	// The slug follows the name until the user edits it. A ref, so flipping
	// it does not re-run the effect below.
	const slugDirtyRef = useRef(false);

	useEffect(() => {
		if (!slugDirtyRef.current) {
			setSlug(slugify(name));
		}
	}, [name]);

	const displayModeOptions = useMemo(() => createDisplayModes(), []);

	const handleSubmit = async (
		event?: React.FormEvent<HTMLFormElement>
	): Promise<void> => {
		event?.preventDefault();

		const trimmedName = name.trim();
		if ('' === trimmedName) {
			setError(
				__('Please enter a name for the FORM.', 'blakol-configurator')
			);
			return;
		}

		setError(null);
		setSubmitting(true);

		const result = await createForm({
			name: trimmedName,
			slug: slug.trim(),
			displayMode,
		});

		setSubmitting(false);

		if (result.kind === 'created') {
			onCreated(result.form);
			return;
		}

		setError(result.message);
	};

	return (
		<Modal
			title={__('Create a new FORM', 'blakol-configurator')}
			onRequestClose={onClose}
			className="blakol-cfw-create-modal"
		>
			<form onSubmit={handleSubmit}>
				<div className="blakol-cfw-create-modal__body">
					{error && (
						<Notice
							status="error"
							isDismissible={false}
							onRemove={() => setError(null)}
						>
							{error}
						</Notice>
					)}

					<TextControl
						label={__('Name', 'blakol-configurator')}
						value={name}
						onChange={(value: string) => setName(value)}
						help={__(
							'Shown in the admin builder. Customers never see this name.',
							'blakol-configurator'
						)}
						__next40pxDefaultSize
						__nextHasNoMarginBottom
					/>

					<TextControl
						label={__('Slug', 'blakol-configurator')}
						value={slug}
						onChange={(value: string) => {
							slugDirtyRef.current = true;
							setSlug(value);
						}}
						help={__(
							'URL-safe identifier. Auto-generated from the name unless you edit it.',
							'blakol-configurator'
						)}
						__next40pxDefaultSize
						__nextHasNoMarginBottom
					/>

					<SelectControl
						label={__('Display mode', 'blakol-configurator')}
						value={displayMode}
						options={displayModeOptions}
						onChange={(value: string) =>
							setDisplayMode(value as FormSummary['displayMode'])
						}
						help={__(
							'Where the FORM appears on the product page. You can change this later.',
							'blakol-configurator'
						)}
						__next40pxDefaultSize
						__nextHasNoMarginBottom
					/>

					<div className="blakol-cfw-create-modal__actions">
						<Button
							variant="tertiary"
							onClick={onClose}
							disabled={submitting}
						>
							{__('Cancel', 'blakol-configurator')}
						</Button>
						<Button
							variant="primary"
							type="submit"
							isBusy={submitting}
							disabled={submitting || '' === name.trim()}
						>
							{__('Create FORM', 'blakol-configurator')}
						</Button>
					</div>
				</div>
			</form>
		</Modal>
	);
}

export default CreateFormModal;
