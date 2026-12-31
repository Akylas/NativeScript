import { StackLayout } from './stack-layout';
import { Label } from '../label';
import { StyleScope, addTaggedAdditionalCSS, removeTaggedAdditionalCSS } from '../styling/style-scope';
import { parse } from '../../css/reworkcss.js';

// first/last/only/nth-child coloured with distinct colours so a view tells which selectors currently match it.
const CSS = `
	.row:first-child { color: red; }
	.row:last-child { background-color: blue; }
	.row:only-child { border-width: 3; }
	.row:nth-child(2) { font-size: 20; }
	.row:nth-last-child(2) { opacity: 0.5; }
	.row:first-child .inner { color: green; }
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

function state(view: Label) {
	return {
		first: view.style.color?.toString() === '#FF0000',
		last: view.style.backgroundColor?.toString() === '#0000FF',
		only: view.style.borderTopWidth === 3,
		second: view.style.fontSize === 20,
		secondLast: view.style.opacity === 0.5,
	};
}

function flags(view: Label) {
	const s = state(view);

	return [s.first && 'first', s.last && 'last', s.only && 'only', s.second && 'second', s.secondLast && 'secondLast'].filter(Boolean).join(',');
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

describe('structural pseudo-classes on a layout', () => {
	// The style sheet goes in as a parsed tree: parsing css text is asynchronous, so a text style sheet is not applied yet when the views are created.
	beforeAll(() => {
		addTaggedAdditionalCSS(parse(CSS) as any, 'structural-pseudo-classes-spec');
	});

	afterAll(() => {
		removeTaggedAdditionalCSS('structural-pseudo-classes-spec');
	});

	it('matches when the group is loaded', async () => {
		const { rows } = await createLoadedStack(3);
		expect(rows.map(flags)).toEqual(['first', 'second,secondLast', 'last']);
	});

	it('a single row is first, last and only', async () => {
		const { rows } = await createLoadedStack(1);
		expect(flags(rows[0])).toBe('first,last,only');
	});

	it('addChild updates the previous last child and the new one', async () => {
		const { stack, rows } = await createLoadedStack(2);
		expect(rows.map(flags)).toEqual(['first,secondLast', 'last,second']);
		const added = row();
		stack.addChild(added);
		expect([...rows, added].map(flags)).toEqual(['first', 'second,secondLast', 'last']);
	});

	it('addChild to an only child ends :only-child', async () => {
		const { stack, rows } = await createLoadedStack(1);
		stack.addChild(row());
		expect(flags(rows[0])).toBe('first,secondLast');
	});

	it('insertChild updates the neighbours', async () => {
		const { stack, rows } = await createLoadedStack(2);
		const inserted = row();
		stack.insertChild(inserted, 0);
		expect([inserted, ...rows].map(flags)).toEqual(['first', 'second,secondLast', 'last']);
		const middle = row();
		stack.insertChild(middle, 2);
		expect([inserted, rows[0], middle, rows[1]].map(flags)).toEqual(['first', 'second', 'secondLast', 'last']);
	});

	it('removeChild updates the remaining children', async () => {
		const { stack, rows } = await createLoadedStack(3);
		stack.removeChild(rows[0]);
		expect([rows[1], rows[2]].map(flags)).toEqual(['first,secondLast', 'last,second']);
		stack.removeChild(rows[2]);
		expect(flags(rows[1])).toBe('first,last,only');
	});

	it('removeChild of the last child makes the previous one last', async () => {
		const { stack, rows } = await createLoadedStack(3);
		stack.removeChild(rows[2]);
		expect([rows[0], rows[1]].map(flags)).toEqual(['first,secondLast', 'last,second']);
	});

	it('a reorder (remove then insert) updates every affected child', async () => {
		const { stack, rows } = await createLoadedStack(3);
		stack.removeChild(rows[2]);
		stack.insertChild(rows[2], 0);
		expect([rows[2], rows[0], rows[1]].map(flags)).toEqual(['first', 'second,secondLast', 'last']);
	});

	it('removeChildren leaves nothing pending and children can be added again', async () => {
		const { stack, rows } = await createLoadedStack(3);
		stack.removeChildren();
		expect(stack.getChildrenCount()).toBe(0);
		const again = row();
		stack.addChild(again);
		expect(flags(again)).toBe('first,last,only');
		expect(rows.length).toBe(3);
	});

	it('collapsed children count, as in browsers', async () => {
		const { rows } = await createLoadedStack(3);
		rows[0].visibility = 'collapse';
		expect(flags(rows[0])).toBe('first');
		expect(flags(rows[1])).toBe('second,secondLast');
	});

	it('descendants of a row follow the :first-child state of the row', async () => {
		const { stack } = await createLoadedStack(1);
		const inner = new Label();
		inner.className = 'inner';
		const group = new StackLayout();
		group.className = 'row';
		group.addChild(inner);
		stack.insertChild(group, 0);
		expect(inner.style.color?.toString()).toBe('#008000');
		const before = row();
		stack.insertChild(before, 0);
		expect(inner.style.color).toBeUndefined();
		stack.removeChild(before);
		expect(inner.style.color?.toString()).toBe('#008000');
	});

	it('does not restyle the whole subtree, only the views whose position changed', async () => {
		const { stack, rows } = await createLoadedStack(4);
		const onChange = rows.map((view) => vi.spyOn(view._cssState, 'onChange'));
		stack.addChild(row());
		expect(onChange.map((spy) => spy.mock.calls.length)).toEqual([0, 0, 0, 0]);
		// the old last child lost :last-child and :nth-last-child(2) moved
		expect(flags(rows[3])).toBe('secondLast');
	});

	it('children added to a group that is not loaded are matched when it loads', async () => {
		const stack = createStack();
		const rows = [row(), row(), row()];
		rows.forEach((view) => stack.addChild(view));
		stack.removeChild(rows[0]);
		stack.callLoaded();
		expect([rows[1], rows[2]].map(flags)).toEqual(['first,secondLast', 'last,second']);
	});
});
