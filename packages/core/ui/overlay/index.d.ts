import { View } from '../core/view';

/**
 * Options of an overlay.
 */
export interface OverlayOptions {
	/**
	 * Keep the view out of the system bars and the display cutout. The window is edge to edge, so without it the view is laid out under them.
	 * @default true
	 */
	safeArea?: boolean;

	/**
	 * Also keep the view above the on screen keyboard.
	 * @default false
	 */
	avoidKeyboard?: boolean;
}

/**
 * Shows a view over the content of the window that is in front, above the frame and its pages. The view is laid out in the whole window (less
 * the insets of `OverlayOptions`) as a child of a grid layout, so its `horizontalAlignment`, `verticalAlignment` and margins place it. A touch
 * outside the overlay views goes to the page under them.
 *
 * The view is a child of the overlay for as long as it is on screen: it is loaded when it is added and unloaded when it is removed, and it is
 * rebuilt in the new window when the window is recreated (the activity on Android). The overlay views are in front of each other in the order
 * they were added.
 *
 * Android only: on iOS nothing is shown and this returns false.
 *
 * @param view The view to show. It must not have a parent.
 * @param options The options.
 * @returns true when the view is on screen, false when there is no window to show it in yet (it is then shown as soon as one is in front) or on iOS.
 */
export function addOverlay(view: View, options?: OverlayOptions): boolean;

/**
 * Removes a view added with `addOverlay`. The view is unloaded and has no parent afterwards.
 * @param view The view to remove.
 * @returns true when the view was an overlay.
 */
export function removeOverlay(view: View): boolean;

/**
 * Whether the view was added with `addOverlay` and not removed since, whether it is on screen or not.
 * @param view The view to look for.
 */
export function hasOverlay(view: View): boolean;
