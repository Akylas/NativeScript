import { LayoutBase as LayoutBaseDefinition } from './layout-base';
import { CoreTypes } from '../../core-types';
import { View, CustomLayoutView, AddChildFromBuilder } from '../core/view';
import { booleanConverter, getViewById } from '../core/view-base';
import { Property } from '../core/properties';
import { profile } from '../../profiling';
import { hasPositionalStructuralSelectors, hasStructuralSelectors } from '../styling/css-selector';

export class LayoutBaseCommon extends CustomLayoutView implements LayoutBaseDefinition, AddChildFromBuilder {
	private _subViews = new Array<View>();
	private _structureNotificationsSuspended = false;

	public _addChildFromBuilder(name: string, value: any) {
		if (value instanceof View) {
			this.addChild(value);
		}
	}

	getChildrenCount(): number {
		return this._subViews.length;
	}

	// overrides the base property.
	get _childrenCount(): number {
		return this._subViews.length;
	}

	getChildAt(index: number): View {
		return this._subViews[index];
	}

	getChildIndex(child: View): number {
		return this._subViews.indexOf(child);
	}

	public getChildById(id: string) {
		return getViewById(this, id);
	}

	public _registerLayoutChild(child: View) {
		//Overridden
	}

	public _unregisterLayoutChild(child: View) {
		//Overridden
	}

	/**
	 * @private
	 * The children changed (added, removed, inserted: a reorder is a remove and an insert): the views whose position changed
	 * re-evaluate their structural pseudo-classes. The first and last two children cover :first-child, :last-child and :only-child.
	 * :nth-child() and :nth-last-child() depend on the exact position and update every child. Nothing happens until a style sheet
	 * uses one of these selectors.
	 */
	_notifyChildrenStructureChanged(): void {
		if (this._structureNotificationsSuspended || !hasStructuralSelectors()) {
			return;
		}

		const count = this._subViews.length;
		if (hasPositionalStructuralSelectors()) {
			// Iterate a copy: a style update may add or remove children.
			this._subViews.slice().forEach((child) => child._structuralPseudoClassesChanged());

			return;
		}

		const edges = new Set([0, 1, count - 2, count - 1]);
		const children: View[] = [];
		edges.forEach((index) => {
			const child = index >= 0 && index < count ? this._subViews[index] : null;
			if (child) {
				children.push(child);
			}
		});
		children.forEach((child) => child._structuralPseudoClassesChanged());
	}

	@profile
	public addChild(child: View): void {
		// TODO: Do we need this method since we have the core logic in the View implementation?
		this._subViews.push(child);
		this._addView(child);
		this._registerLayoutChild(child);
		this._notifyChildrenStructureChanged();
	}

	public insertChild(child: View, atIndex: number): boolean {
		if (atIndex > -1) {
			// A re-attached child keeps its scope, so inheriting it won't re-match its css state
			const isReattached = child._styleScope === this._styleScope;
			this._subViews.splice(atIndex, 0, child);
			this._addView(child, atIndex);
			this._registerLayoutChild(child);
			this._invalidateSiblingCssState(isReattached ? atIndex : atIndex + 1, atIndex + 2);
			this._notifyChildrenStructureChanged();
			return true;
		}
		return false;
	}

	@profile
	public removeChild(child: View): void {
		this._removeView(child);

		// TODO: consider caching the index on the child.
		const index = this._subViews.indexOf(child);
		if (index > -1) {
			this._subViews.splice(index, 1);
			this._unregisterLayoutChild(child);
			this._invalidateSiblingCssState(index, index + 1);
			this._notifyChildrenStructureChanged();
		}
	}

	// Sibling combinator matches are cached and never re-queried on tree changes.
	// Appending changes no predecessor, so addChild skips invalidation.
	private _invalidateSiblingCssState(fromIndex: number, adjacentEndIndex: number): void {
		const scope = this._styleScope;
		if (!scope) {
			return;
		}

		const general = scope.hasSiblingCombinatorSelectors;
		if (!general && !scope.hasAdjacentCombinatorSelectors) {
			return;
		}

		// '+' only affects views whose direct predecessor changed
		const end = Math.min(general ? this._subViews.length : adjacentEndIndex, this._subViews.length);
		for (let i = fromIndex; i < end; i++) {
			this._subViews[i]._onCssStateChange();
		}
	}

	public removeChildren(): void {
		// No child is left to notify: skip the per-child notifications.
		this._structureNotificationsSuspended = true;
		try {
			while (this.getChildrenCount() !== 0) {
				this.removeChild(this._subViews[this.getChildrenCount() - 1]);
			}
		} finally {
			this._structureNotificationsSuspended = false;
		}
	}

	get padding(): string | CoreTypes.LengthType {
		return this.style.padding;
	}
	set padding(value: string | CoreTypes.LengthType) {
		this.style.padding = value;
	}

	get paddingTop(): CoreTypes.LengthType {
		return this.style.paddingTop;
	}
	set paddingTop(value: CoreTypes.LengthType) {
		this.style.paddingTop = value;
	}

	get paddingRight(): CoreTypes.LengthType {
		return this.style.paddingRight;
	}
	set paddingRight(value: CoreTypes.LengthType) {
		this.style.paddingRight = value;
	}

	get paddingBottom(): CoreTypes.LengthType {
		return this.style.paddingBottom;
	}
	set paddingBottom(value: CoreTypes.LengthType) {
		this.style.paddingBottom = value;
	}

	get paddingLeft(): CoreTypes.LengthType {
		return this.style.paddingLeft;
	}
	set paddingLeft(value: CoreTypes.LengthType) {
		this.style.paddingLeft = value;
	}

	public clipToBounds: boolean;
	public isPassThroughParentEnabled: boolean;

	public _childIndexToNativeChildIndex(index?: number): number {
		if (index === undefined) {
			return undefined;
		}
		let result = 0;
		for (let i = 0; i < index && i < this._subViews.length; i++) {
			result += this._subViews[i]._getNativeViewsCount();
		}

		// The platform base accounts for native subviews that are not children.
		return super._childIndexToNativeChildIndex(result);
	}

	public eachChildView(callback: (child: View) => boolean): void {
		for (let i = 0, length = this._subViews.length; i < length; i++) {
			const retVal = callback(this._subViews[i]);
			if (retVal === false) {
				break;
			}
		}
	}

	public eachLayoutChild(callback: (child: View, isLast: boolean) => void): void {
		let lastChild: View = null;

		this.eachChildView((cv) => {
			cv._eachLayoutView((lv) => {
				if (lastChild && !lastChild.isCollapsed) {
					callback(lastChild, false);
				}

				lastChild = lv;
			});

			return true;
		});

		if (lastChild && !lastChild.isCollapsed) {
			callback(lastChild, true);
		}
	}
}

// by default android view are not clipped while iOS are
export const clipToBoundsProperty = new Property<LayoutBaseCommon, boolean>({
	name: 'clipToBounds',
	defaultValue: __IOS__ ? false : true,
	valueConverter: booleanConverter,
});
clipToBoundsProperty.register(LayoutBaseCommon);

export const isPassThroughParentEnabledProperty = new Property<LayoutBaseCommon, boolean>({
	name: 'isPassThroughParentEnabled',
	defaultValue: false,
	valueConverter: booleanConverter,
});
isPassThroughParentEnabledProperty.register(LayoutBaseCommon);
