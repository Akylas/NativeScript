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

const registry = new OverlayRegistry({
	mount(entry) {
		const activity = Application.android.foregroundActivity;
		const content = activity?.findViewById(android.R.id.content) as android.view.ViewGroup;
		if (!content) {
			return false;
		}
		const host = new GridLayout();
		// a touch no overlay view takes goes to the page under the overlay
		host.isPassThroughParentEnabled = true;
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
		mounted.set(entry, { host, content, activity });
		return true;
	},
	unmount(entry) {
		const overlay = mounted.get(entry);
		if (!overlay) {
			return;
		}
		mounted.delete(entry);
		const { host, content } = overlay;
		attempt(() => host.callUnloaded());
		attempt(() => content.removeView(host.nativeViewProtected));
		// the view has no parent again: it can be added to another overlay or window
		attempt(() => host.removeChild(entry.view));
		host._isAddedToNativeVisualTree = false;
		attempt(() => host._tearDownUI(true));
	},
});

let listening = false;
function listen() {
	if (listening) {
		return;
	}
	listening = true;
	Application.android.on(Application.android.activityResumedEvent, () => registry.mountPending());
	Application.android.on(Application.android.activityDestroyedEvent, (args: AndroidActivityEventData) => {
		registry.unmountWhere((entry) => mounted.get(entry)?.activity === args.activity);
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
