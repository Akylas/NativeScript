import { StackLayout } from './stack-layout';
import { Label } from '../label';
import { StyleScope, addTaggedAdditionalCSS, removeTaggedAdditionalCSS } from '../styling/style-scope';
import { parse } from '../../css/reworkcss.js';
import { hasPositionalStructuralSelectors, hasStructuralSelectors } from '../styling/css-selector';

// Kept apart from layout-base-structure.spec.ts: whether a positional selector (:nth-child) exists is process wide, and here only the
// edge selectors exist, so a layout notifies the first and last two children only.
const CSS = `
	.row:first-child { color: red; }
	.row:last-child { background-color: blue; }
	.row:only-child { opacity: 0.5; }
`;

// A StackLayout with its own style scope, so the application level style sheet reaches the rows added to it.
function createStack(): StackLayout {
	const stack = new StackLayout();
	stack._styleScope = new StyleScope();

	return stack;
}

function row(): Label {
	const label = new Label();
	label.className = 'row';

	return label;
}

function flags(view: Label): string {
	const state = [view.style.color?.toString() === '#FF0000' && 'first', view.style.backgroundColor?.toString() === '#0000FF' && 'last', view.style.opacity === 0.5 && 'only'];

	return state.filter(Boolean).join(',');
}

async function createLoadedStack(count: number) {
	const stack = createStack();
	const rows: Label[] = [];
	for (let i = 0; i < count; i++) {
		const label = row();
		rows.push(label);
		stack.addChild(label);
	}
	stack.callLoaded();

	return { stack, rows };
}

describe('edge structural pseudo-classes on a layout', () => {
	// The style sheet goes in as a parsed tree: parsing css text is asynchronous, so a text style sheet is not applied yet when the views are created.
	beforeAll(() => {
		addTaggedAdditionalCSS(parse(CSS) as any, 'structural-pseudo-classes-spec');
	});

	afterAll(() => {
		removeTaggedAdditionalCSS('structural-pseudo-classes-spec');
	});

	it('only the edge selectors are in use', async () => {
		await createLoadedStack(1);
		expect(hasStructuralSelectors()).toBe(true);
		expect(hasPositionalStructuralSelectors()).toBe(false);
	});

	it('addChild updates the previous last child', async () => {
		const { stack, rows } = await createLoadedStack(3);
		expect(rows.map(flags)).toEqual(['first', '', 'last']);
		const added = row();
		stack.addChild(added);
		expect([...rows, added].map(flags)).toEqual(['first', '', '', 'last']);
	});

	it('insertChild at the start updates the previous first child', async () => {
		const { stack, rows } = await createLoadedStack(3);
		const inserted = row();
		stack.insertChild(inserted, 0);
		expect([inserted, ...rows].map(flags)).toEqual(['first', '', '', 'last']);
	});

	it('removeChild of the first, of the last and of a middle child', async () => {
		const { stack, rows } = await createLoadedStack(4);
		stack.removeChild(rows[0]);
		expect([rows[1], rows[2], rows[3]].map(flags)).toEqual(['first', '', 'last']);
		stack.removeChild(rows[3]);
		expect([rows[1], rows[2]].map(flags)).toEqual(['first', 'last']);
		stack.removeChild(rows[1]);
		expect(flags(rows[2])).toBe('first,last,only');
	});

	it('a child added to an only child ends :only-child', async () => {
		const { stack, rows } = await createLoadedStack(1);
		expect(flags(rows[0])).toBe('first,last,only');
		stack.addChild(row());
		expect(flags(rows[0])).toBe('first');
	});
});
