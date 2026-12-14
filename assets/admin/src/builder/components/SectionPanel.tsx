/**
 * A `PanelBody` whose header can carry a short badge saying what the
 * collapsed section holds, such as "Flat fee", "Per character" or "On".
 *
 * The badge names what is set, not the amounts, and is left out (rather
 * than saying "None") when the section is empty.
 */

import { PanelBody } from '@wordpress/components';

interface SectionPanelProps {
	/** Section title, shown in the header as usual. */
	title: string;
	/** Badge text for the header, or null/undefined when nothing is set. */
	badge?: string | null;
	className?: string;
	children: React.ReactNode;
}

export function SectionPanel({
	title,
	badge,
	className,
	children,
}: SectionPanelProps): JSX.Element {
	// `PanelBody` types `title` as a string but renders any node. The cast
	// lets the badge be a real element that screen readers read with the
	// title, unlike CSS-generated content.
	const heading = badge
		? ((
				<>
					{title}
					<span className="blakol-cfw-section-badge">{badge}</span>
				</>
			) as unknown as string)
		: title;

	return (
		<PanelBody title={heading} initialOpen={false} className={className}>
			{children}
		</PanelBody>
	);
}

export default SectionPanel;
