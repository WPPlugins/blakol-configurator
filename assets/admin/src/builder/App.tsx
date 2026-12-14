/**
 * Root component of the admin builder: shows the FORM list or the edit page
 * for one FORM, depending on the route.
 */

import { SlotFillProvider } from '@wordpress/components';

import { useRoute } from './useRoute';
import { EditFormPage } from './views/EditFormPage';
import { FormsList } from './views/FormsList';

/**
 * Top-level layout: the active view.
 */
export function App(): JSX.Element {
	const route = useRoute();

	return (
		<SlotFillProvider>
			<div className="blakol-cfw-admin__shell">
				{route.view === 'list' ? (
					<FormsList />
				) : (
					<EditFormPage formId={route.formId} />
				)}
			</div>
		</SlotFillProvider>
	);
}

export default App;
