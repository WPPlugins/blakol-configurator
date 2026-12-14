/**
 * A data table's answers, drawn again as a read-only grid with the same
 * headings. Used on the product page and in the cart and checkout details.
 *
 * It is a grid of `div`s with table roles, not a `<table>`: it sits inside the
 * cart's own table, where WooCommerce's mobile styles and themes restyle every
 * nested table. Screen readers read it the same way.
 */

/** What an unanswered cell shows, so it reads as blank rather than missing. */
const EMPTY_CELL = '—';

/**
 * Normalize an axis (columns or rows) to `[{ key, label }]`.
 *
 * @param {*} raw Raw config columns/rows.
 * @return {Array<{key: string, label: string}>} Clean axis specs.
 */
export function axis(raw) {
	return (Array.isArray(raw) ? raw : [])
		.filter((e) => e && typeof e === 'object' && e.key)
		.map((e) => ({
			key: String(e.key),
			label:
				e.label !== undefined && e.label !== ''
					? String(e.label)
					: String(e.key),
		}));
}

/**
 * The answers of a data table as headings and rows of text, or null when no
 * cell was filled in. The field writes its full shape the moment it renders,
 * so a grid nobody touched is an object of blanks, not an empty value.
 *
 * Mirror of PHP `DataTableField::cart_table()`.
 *
 * @param {*} value  Stored value: `{ row_key: { col_key: value } }`.
 * @param {*} config The field's config (`columns` / `rows`).
 * @return {{columns: string[], rows: Array<{label: string, cells: string[]}>}|null} The grid.
 */
export function answerGrid(value, config) {
	const cfg = config && typeof config === 'object' ? config : {};
	const columns = axis(cfg.columns);
	const rows = axis(cfg.rows);
	const stored = value && typeof value === 'object' ? value : {};
	let filled = false;

	const gridRows = rows.map((row) => ({
		label: row.label,
		cells: columns.map((col) => {
			const raw = stored[row.key] ? stored[row.key][col.key] : '';
			const text =
				typeof raw === 'string' || typeof raw === 'number'
					? String(raw).trim()
					: '';
			filled = filled || text !== '';
			return text;
		}),
	}));

	return filled
		? { columns: columns.map((col) => col.label), rows: gridRows }
		: null;
}

/**
 * Whether a value from the server is a grid this module can draw.
 *
 * @param {*} grid Candidate.
 * @return {boolean} True for `{ columns: [...], rows: [...] }`.
 */
export function isAnswerGrid(grid) {
	return (
		!!grid &&
		typeof grid === 'object' &&
		Array.isArray(grid.columns) &&
		Array.isArray(grid.rows)
	);
}

/**
 * One cell of the grid.
 *
 * @param {string} role     ARIA role.
 * @param {string} modifier Class modifier ('' for a plain answer).
 * @param {string} text     Cell text. Set as text, never as markup.
 * @return {HTMLElement} The cell.
 */
function buildCell(role, modifier, text) {
	const cell = document.createElement('div');
	cell.className = 'blakol-cfw-answer-table__cell';
	if (modifier !== '') {
		cell.classList.add(`blakol-cfw-answer-table__cell--${modifier}`);
	}
	cell.setAttribute('role', role);
	cell.textContent = text;
	return cell;
}

/**
 * One row of the grid.
 *
 * @param {HTMLElement[]} cells The row's cells.
 * @return {HTMLElement} The row.
 */
function buildRow(cells) {
	const row = document.createElement('div');
	row.className = 'blakol-cfw-answer-table__row';
	row.setAttribute('role', 'row');
	cells.forEach((cell) => row.appendChild(cell));
	return row;
}

/**
 * Draw a grid of answers.
 *
 * @param {{columns: string[], rows: Array<{label: string, cells: string[]}>}} grid The answers.
 * @param {string}                                                             name The field's name, for screen readers.
 * @return {HTMLElement} The table, in a box that scrolls sideways when the
 *                       table is wider than the space it was given.
 */
export function buildAnswerTable(grid, name) {
	const table = document.createElement('div');
	table.className = 'blakol-cfw-answer-table';
	table.setAttribute('role', 'table');
	if (name) {
		table.setAttribute('aria-label', name);
	}
	// How many answer columns share the width, however many the author made.
	table.style.setProperty(
		'--blakol-cfw-answer-table-cols',
		String(grid.columns.length)
	);

	table.appendChild(
		buildRow(
			[buildCell('cell', 'corner', '')].concat(
				grid.columns.map((text) =>
					buildCell('columnheader', 'column', String(text))
				)
			)
		)
	);

	grid.rows.forEach((row) => {
		const cells = Array.isArray(row.cells) ? row.cells : [];
		table.appendChild(
			buildRow(
				[buildCell('rowheader', 'row', String(row.label))].concat(
					grid.columns.map((unused, index) => {
						const text = String(cells[index] ?? '').trim();
						return text === ''
							? buildCell('cell', 'empty', EMPTY_CELL)
							: buildCell('cell', '', text);
					})
				)
			)
		);
	});

	const scroller = document.createElement('div');
	scroller.className = 'blakol-cfw-answer-table-scroll';
	scroller.appendChild(table);
	return scroller;
}
