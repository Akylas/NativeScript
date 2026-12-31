import { LayoutBaseCommon } from '../layouts/layout-base-common';
import type { View } from '../core/view';
import { OverlayDriver, OverlayEntry, OverlayRegistry } from './overlay-common';

function createView() {
	return new LayoutBaseCommon() as unknown as View;
}

function createDriver(hasWindow = true) {
	const state = { hasWindow, onScreen: [] as View[], log: [] as string[] };
	const driver: OverlayDriver = {
		mount(entry: OverlayEntry) {
			if (!state.hasWindow) {
				return false;
			}
			state.onScreen.push(entry.view);
			state.log.push('mount');
			return true;
		},
		unmount(entry: OverlayEntry) {
			state.onScreen.splice(state.onScreen.indexOf(entry.view), 1);
			state.log.push('unmount');
		},
	};
	return { driver, state };
}

describe('OverlayRegistry', () => {
	it('shows an added view and tells so', () => {
		const { driver, state } = createDriver();
		const registry = new OverlayRegistry(driver);
		const view = createView();

		expect(registry.add(view)).toBe(true);
		expect(registry.has(view)).toBe(true);
		expect(state.onScreen).toEqual([view]);
	});

	it('keeps a view added while there is no window and shows it when one comes', () => {
		const { driver, state } = createDriver(false);
		const registry = new OverlayRegistry(driver);
		const view = createView();

		expect(registry.add(view)).toBe(false);
		expect(registry.has(view)).toBe(true);
		expect(state.onScreen).toEqual([]);

		state.hasWindow = true;
		registry.mountPending();
		expect(state.onScreen).toEqual([view]);
	});

	it('does not show twice a view that is on screen', () => {
		const { driver, state } = createDriver();
		const registry = new OverlayRegistry(driver);
		registry.add(createView());

		registry.mountPending();
		expect(state.log).toEqual(['mount']);
	});

	it('refuses a value that is not a view, a view that has a parent and a view added twice', () => {
		const { driver } = createDriver();
		const registry = new OverlayRegistry(driver);
		const view = createView();
		const child = createView();
		(child as any).parent = createView();

		expect(() => registry.add({} as View)).toThrow('Invalid overlay view');
		expect(() => registry.add(child)).toThrow('already has a parent');
		registry.add(view);
		expect(() => registry.add(view)).toThrow('already an overlay');
	});

	it('forgets a view that the driver could not show because of an error', () => {
		const registry = new OverlayRegistry({
			mount() {
				throw new Error('native');
			},
			unmount() {},
		});
		const view = createView();

		expect(() => registry.add(view)).toThrow('native');
		expect(registry.has(view)).toBe(false);
	});

	it('removes a view from the screen and from the list', () => {
		const { driver, state } = createDriver();
		const registry = new OverlayRegistry(driver);
		const view = createView();
		registry.add(view);

		expect(registry.remove(view)).toBe(true);
		expect(state.onScreen).toEqual([]);
		expect(registry.has(view)).toBe(false);
		expect(registry.remove(view)).toBe(false);
		expect(state.log).toEqual(['mount', 'unmount']);
	});

	it('removes a view that was never on screen without asking the driver', () => {
		const { driver, state } = createDriver(false);
		const registry = new OverlayRegistry(driver);
		const view = createView();
		registry.add(view);

		expect(registry.remove(view)).toBe(true);
		expect(state.log).toEqual([]);
	});

	it('takes the views of a window off the screen, keeps them, and shows them again after the ones that stayed, in the order they were added', () => {
		const { driver, state } = createDriver();
		const registry = new OverlayRegistry(driver);
		const first = createView();
		const second = createView();
		const third = createView();
		registry.add(first);
		registry.add(second);
		registry.add(third);

		registry.unmountWhere((entry) => entry.view !== second);
		expect(state.onScreen).toEqual([second]);
		expect(registry.has(first)).toBe(true);

		registry.mountPending();
		expect(state.onScreen).toEqual([second, first, third]);
	});

	it('tries every pending view when one cannot be shown, then reports the first error', () => {
		const shown: View[] = [];
		let broken: View | undefined;
		let window = false;
		const registry = new OverlayRegistry({
			mount(entry: OverlayEntry) {
				if (!window) {
					return false;
				}
				if (entry.view === broken) {
					throw new Error('native');
				}
				shown.push(entry.view);
				return true;
			},
			unmount() {},
		});
		const first = createView();
		const second = createView();
		const third = createView();
		broken = second;
		registry.add(first);
		registry.add(second);
		registry.add(third);

		window = true;
		expect(() => registry.mountPending()).toThrow('native');
		expect(shown).toEqual([first, third]);
		expect(registry.has(second)).toBe(true);
	});
});
