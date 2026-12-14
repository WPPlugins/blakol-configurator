/**
 * The "Add field" type picker, grouped by field category.
 */

import { Button, Dropdown, MenuGroup, MenuItem } from '@wordpress/components';
import { useSelect } from '@wordpress/data';
import { __ } from '@wordpress/i18n';

import { categoryLabel, categoryRank } from '../../fieldCategories';
import { STORE_NAME } from '../../store';
import type { FieldTypeCatalogEntry } from '../../types';

interface AddFieldControlProps {
	onAdd: (entry: FieldTypeCatalogEntry) => void;
}

export function AddFieldControl({ onAdd }: AddFieldControlProps): JSX.Element {
	type Sel = {
		getFieldTypeCatalog: () => FieldTypeCatalogEntry[];
	};
	const catalog = useSelect(
		(select) =>
			(select(STORE_NAME) as unknown as Sel).getFieldTypeCatalog(),
		[]
	);

	// Group catalogue entries by category, preserving registry order.
	const groups: Array<{ category: string; items: FieldTypeCatalogEntry[] }> =
		[];
	catalog.forEach((entry) => {
		let g = groups.find((x) => x.category === entry.category);
		if (!g) {
			g = { category: entry.category, items: [] };
			groups.push(g);
		}
		g.items.push(entry);
	});
	// Declared section order, so the picker does not depend on which
	// registrar ran first.
	groups.sort((a, b) => categoryRank(a.category) - categoryRank(b.category));

	return (
		<Dropdown
			className="blakol-cfw-fields__add"
			renderToggle={({ isOpen, onToggle }) => (
				<Button
					variant="primary"
					onClick={onToggle}
					aria-expanded={isOpen}
				>
					{__('Add field', 'blakol-configurator')}
				</Button>
			)}
			renderContent={({ onClose }) => (
				<div className="blakol-cfw-fields__picker">
					{groups.map((g) => (
						<MenuGroup
							key={g.category}
							label={categoryLabel(g.category)}
						>
							{g.items.map((entry) => (
								<MenuItem
									key={entry.type}
									onClick={() => {
										onAdd(entry);
										onClose();
									}}
								>
									{entry.label}
								</MenuItem>
							))}
						</MenuGroup>
					))}
				</div>
			)}
		/>
	);
}

export default AddFieldControl;
