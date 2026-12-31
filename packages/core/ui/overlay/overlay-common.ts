import { View } from '../core/view';
import type { OverlayOptions } from '.';

export interface OverlayEntry {
	readonly view: View;
	readonly options: OverlayOptions;
	mounted: boolean;
}

export interface OverlayDriver {
	/**
	 * Shows the overlay in the window that is in front.
	 * @returns false when there is no window yet.
	 */
	mount(entry: OverlayEntry): boolean;
	unmount(entry: OverlayEntry): void;
}

/**
 * Keeps the overlays that were asked for, in the order they were added, and hands them to a platform driver. An overlay stays registered
 * when its window goes away, to be shown again in the next one.
 */
export class OverlayRegistry {
	private readonly entries: OverlayEntry[] = [];

	constructor(private readonly driver: OverlayDriver) {}

	add(view: View, options: OverlayOptions = {}): boolean {
		if (!(view instanceof View)) {
			throw new Error(`Invalid overlay view: ${view}`);
		}
		if (this.has(view)) {
			throw new Error(`View ${view} is already an overlay`);
		}
		if (view.parent) {
			throw new Error(`View ${view} already has a parent`);
		}
		const entry: OverlayEntry = { view, options, mounted: false };
		this.entries.push(entry);
		try {
			return this.mount(entry);
		} catch (error) {
			this.entries.splice(this.entries.indexOf(entry), 1);
			throw error;
		}
	}

	remove(view: View): boolean {
		const index = this.entries.findIndex((entry) => entry.view === view);
		if (index < 0) {
			return false;
		}
		const [entry] = this.entries.splice(index, 1);
		this.unmount(entry);
		return true;
	}

	has(view: View): boolean {
		return this.entries.some((entry) => entry.view === view);
	}

	/**
	 * A window is in front: shows the overlays that are not on screen. Every overlay is tried, the first error is thrown at the end.
	 */
	mountPending(): void {
		let failure: { error: unknown } | undefined;
		for (const entry of [...this.entries]) {
			if (!entry.mounted) {
				try {
					this.mount(entry);
				} catch (error) {
					// one overlay that cannot be shown must not keep the others off the screen
					failure ??= { error };
				}
			}
		}
		if (failure) {
			throw failure.error;
		}
	}

	/**
	 * A window is going away: takes its overlays off the screen and keeps them registered.
	 * @param belongsToWindow Tells whether an overlay is in that window.
	 */
	unmountWhere(belongsToWindow: (entry: OverlayEntry) => boolean): void {
		for (const entry of this.entries) {
			if (entry.mounted && belongsToWindow(entry)) {
				this.unmount(entry);
			}
		}
	}

	private mount(entry: OverlayEntry): boolean {
		entry.mounted = this.driver.mount(entry);
		return entry.mounted;
	}

	private unmount(entry: OverlayEntry): void {
		if (entry.mounted) {
			entry.mounted = false;
			this.driver.unmount(entry);
		}
	}
}
