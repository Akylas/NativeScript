import type { View } from '../core/view';
import type { OverlayOptions } from '.';

// Not implemented on iOS: nothing is shown and nothing is kept.
export function addOverlay(view: View, options?: OverlayOptions): boolean {
	return false;
}

export function removeOverlay(view: View): boolean {
	return false;
}

export function hasOverlay(view: View): boolean {
	return false;
}
