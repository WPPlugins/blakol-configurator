/**
 * The one place the free builder points out Pro (WordPress.org guideline 5
 * allows saying which features a separate plugin adds): a short static list
 * under the FORM list, with no button or link. It matches the readme's
 * "Pro features (coming soon)" section.
 */

import { __ } from '@wordpress/i18n';

export function ComingInPro(): JSX.Element {
	const items = [
		__(
			'14 more field types: swatches, range slider, date range, signature, address, repeater and more',
			'blakol-configurator'
		),
		__(
			'Pop-up, drawer and full-page display, and a visual flow builder',
			'blakol-configurator'
		),
		__(
			'Branching steps, AND/OR conditions and a sticky summary',
			'blakol-configurator'
		),
		__(
			'Pricing per option, formulas, lookup tables, tiers and per role',
			'blakol-configurator'
		),
		__(
			'FORM templates, duplicate, import and export',
			'blakol-configurator'
		),
		__(
			'Edit from cart, save for later, share by link, PDF, presets and quote requests',
			'blakol-configurator'
		),
		__('A translation panel with auto-translate', 'blakol-configurator'),
	];
	return (
		<section className="blakol-cfw-coming-in-pro">
			<h2 className="blakol-cfw-coming-in-pro__title">
				{__('Coming in Pro', 'blakol-configurator')}
			</h2>
			<p className="blakol-cfw-coming-in-pro__note">
				{__(
					'Pro will be a separate plugin. It will add:',
					'blakol-configurator'
				)}
			</p>
			<ul className="blakol-cfw-coming-in-pro__list">
				{items.map((item) => (
					<li key={item}>{item}</li>
				))}
			</ul>
		</section>
	);
}

export default ComingInPro;
