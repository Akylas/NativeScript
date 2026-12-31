import { Application } from '../../application';
import type { AndroidActivityEventData } from '../../application/application-interfaces';
import { Trace } from '../../trace';
import { layout } from '../../utils';
import { GridLayout } from '../layouts/grid-layout';
import type { OverlayOptions } from '.';
import { OverlayEntry, OverlayRegistry } from './overlay-common';
import type { View } from '../core/view';

interface MountedOverlay {
	host: GridLayout;
	content: android.view.ViewGroup;
	activity: android.app.Activity;
}

const mounted = new Map<OverlayEntry, MountedOverlay>();

function applyInsets(host: GridLayout, options: OverlayOptions, insets: androidx.core.view.WindowInsetsCompat) {
	const type = androidx.core.view.WindowInsetsCompat.Type;
	let types = 0;
	if (options.safeArea !== false) {
		types |= type.systemBars() | type.displayCutout();
	}
	if (options.avoidKeyboard) {
		types |= type.ime();
	}
	const bars = insets.getInsets(types);
	host.paddingLeft = layout.toDeviceIndependentPixels(bars.left);
	host.paddingTop = layout.toDeviceIndependentPixels(bars.top);
	host.paddingRight = layout.toDeviceIndependentPixels(bars.right);
	host.paddingBottom = layout.toDeviceIndependentPixels(bars.bottom);
}

function attempt(action: () => void) {
	try {
		action();
	} catch (error) {
		Trace.write(`Overlay: ${error}`, Trace.categories.Error, Trace.messageType.error);
	}
}

function dismantle(host: GridLayout, content: android.view.ViewGroup, view: View) {
	attempt(() => host.callUnloaded());
	attempt(() => content.removeView(host.nativeViewProtected));
	attempt(() => androidx.core.view.ViewCompat.setOnApplyWindowInsetsListener(host.nativeViewProtected, null));
	// the view has no parent again: it can be added to another overlay or window
	attempt(() => {
		if (view.parent === host) {
			host.removeChild(view);
		}
	});
	host._isAddedToNativeVisualTree = false;
	attempt(() => host._tearDownUI(true));
}

const registry = new OverlayRegistry({
	mount(entry) {
		const activity = Application.android.foregroundActivity;
		const content = activity && !activity.isFinishing() && !activity.isDestroyed() ? (activity.findViewById(android.R.id.content) as android.view.ViewGroup) : null;
		if (!content) {
			return false;
		}
		const host = new GridLayout();
		// a touch no overlay view takes goes to the page under the overlay
		host.isPassThroughParentEnabled = true;
		try {
			host.addChild(entry.view);
			// same as a page: the overlay views get the css of the app
			host._updateStyleScope();
			host._setupAsRootView(activity);
			host._isAddedToNativeVisualTree = true;
			const nativeView = host.nativeViewProtected as android.view.ViewGroup;
			if (entry.options.safeArea !== false || entry.options.avoidKeyboard) {
				androidx.core.view.ViewCompat.setOnApplyWindowInsetsListener(
					nativeView,
					new androidx.core.view.OnApplyWindowInsetsListener({
						onApplyWindowInsets(_view, insets) {
							applyInsets(host, entry.options, insets);
							return insets;
						},
					}),
				);
			}
			host.callLoaded();
			content.addView(nativeView, new android.widget.FrameLayout.LayoutParams(android.view.ViewGroup.LayoutParams.MATCH_PARENT, android.view.ViewGroup.LayoutParams.MATCH_PARENT));
			androidx.core.view.ViewCompat.requestApplyInsets(nativeView);
		} catch (error) {
			// nothing is left half set up: the view has no parent again
			dismantle(host, content, entry.view);
			throw error;
		}
		mounted.set(entry, { host, content, activity });
		return true;
	},
	unmount(entry) {
		const overlay = mounted.get(entry);
		if (!overlay) {
			return;
		}
		mounted.delete(entry);
		dismantle(overlay.host, overlay.content, entry.view);
	},
});

let listening = false;
function listen() {
	if (listening) {
		return;
	}
	listening = true;
	Application.android.on(Application.android.activityResumedEvent, () => attempt(() => registry.mountPending()));
	Application.android.on(Application.android.activityDestroyedEvent, (args: AndroidActivityEventData) => {
		registry.unmountWhere((entry) => mounted.get(entry)?.activity === args.activity);
		// the activity in front may already be another one (it resumed before this one was destroyed), and it has no overlay yet
		attempt(() => registry.mountPending());
	});
}

export function addOverlay(view: View, options?: OverlayOptions): boolean {
	listen();
	return registry.add(view, options);
}

export function removeOverlay(view: View): boolean {
	return registry.remove(view);
}

export function hasOverlay(view: View): boolean {
	return registry.has(view);
}
