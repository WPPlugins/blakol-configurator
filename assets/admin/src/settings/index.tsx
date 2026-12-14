/**
 * Entry point of the Settings page. Mounts {@link SettingsPage} into
 * `#blakol-cfw-settings-root`; `Admin\SettingsPage` prints that element and
 * the boot data on `window.blakolCfwSettings`.
 */

import { createRoot } from '@wordpress/element';

import { SettingsPage } from './SettingsPage';

// Built to `assets/admin/build/settings.css`, which `Admin\SettingsPage`
// enqueues.
import './settings.css';

const root = document.getElementById('blakol-cfw-settings-root');
if (root) {
	createRoot(root).render(<SettingsPage />);
}
