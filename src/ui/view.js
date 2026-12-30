import wx from 'wx-node';
import { Application } from '../application.js';
import { getStyle } from '../css.js';
import { Observable } from '../observable.js';
import { getFont } from './font.js';
import { defineProperties, toBoolean } from './property.js';

const SIDES = ['Top', 'Right', 'Bottom', 'Left'];
const ALIGNMENTS = { left: 0, top: 0, start: 0, center: 0.5, middle: 0.5, stretch: 0.5, right: 1, bottom: 1, end: 1 };

let layoutPass = 0;
let pixelsPerDip = 0;

/** A component: a wxWindow, created when the view is attached to the one of its parent. */
export class View extends Observable {
    static tapEvent = 'tap';

    values = {};
    styles = {};
    bindings = [];
    children = [];
    cssRules = [];
    parent = null;
    /** The wxWindow of the view. */
    desktop = null;

    #context;
    #measured = new Map();
    #pass = 0;
    #isLayoutRequested = false;

    get style() {
        return this;
    }
    get page() {
        return this.parent?.page;
    }
    get isLoaded() {
        return Boolean(this.desktop);
    }
    get bindingContext() {
        return this.#context ?? this.parent?.bindingContext;
    }
    set bindingContext(value) {
        this.#context = value;
        this.updateBindings();
    }

    /** The views to place in a layout: the children, or those of a ProxyViewContainer. */
    get layoutChildren() {
        return this.children.flatMap((child) => (child.isProxy ? child.layoutChildren : [child]));
    }

    updateBindings() {
        for (const binding of this.bindings) binding.setContext(this.bindingContext);
        for (const child of this.children) if (undefined === child.#context) child.updateBindings();
    }

    getViewById(id) {
        if (id === this.id) return this;
        for (const child of this.children) {
            const view = child.getViewById(id);
            if (view) return view;
        }
        return undefined;
    }

    addChild(view) {
        this.insertChild(view, this.children.length);
    }

    insertChild(view, index) {
        view.parent = this;
        this.children.splice(index, 0, view);
        view.updateBindings();
        if (this.desktop) View.withoutPainting(this.desktop, () => view.attach(this.getNativeParent(view)));
        this.requestLayout();
    }

    removeChild(view) {
        this.children = this.children.filter((child) => view !== child);
        view.detach();
        view.parent = null;
        this.requestLayout();
    }

    /** Paints once after a change: each new wxWindow would otherwise paint those around it. */
    static withoutPainting(window, change) {
        window.Freeze();
        try {
            change();
        } finally {
            window.Thaw();
        }
    }

    /** Creates the wxWindow of the view and those of its children. */
    attach(nativeParent) {
        this.updateStyles();
        this.desktop = this.createNative(nativeParent);
        this.listenToTaps();
        this.applyFont();
        for (const [name, { apply, default: defaultValue }] of Object.entries(this.constructor.properties)) {
            if (!apply || applyFont === apply || 'className' === name || defaultValue === this[name]) continue;
            apply(this, this[name]);
        }
        for (const child of this.children) child.attach(this.getNativeParent(child));
        this.notify({ eventName: 'loaded' });
    }

    /** The wxWindow containing the one of a child. */
    getNativeParent() {
        return this.desktop;
    }

    listenToTaps() {
        this.desktop.Bind(wx.wxEVT_LEFT_UP, (event) => {
            event.Skip();
            this.raiseTap();
        });
    }

    /** Destroys the wxWindow of the view: later, as one of its event handlers may be running. */
    detach() {
        const native = this.desktop;
        if (!native) return;
        this.forgetNative();
        if (!native.IsAlive()) return;
        native.Hide();
        setImmediate(() => native.IsAlive() && native.Destroy());
    }

    forgetNative() {
        this.notify({ eventName: 'unloaded' });
        this.desktop = null;
        for (const child of this.children) child.forgetNative();
    }

    /** Applies a property to the wxWindow, and to the children inheriting it. */
    applyProperty(name) {
        const { apply, affectsLayout, inherited } = this.constructor.properties[name] ?? {};
        if (this.desktop) apply?.(this, this[name]);
        if (inherited) for (const child of this.children) child.applyProperty(name);
        if (affectsLayout) this.requestLayout();
    }

    /** Changes a property after an action of the user. */
    setFromNative(name, value) {
        const oldValue = this[name];
        if (oldValue === value) return;
        this.values[name] = value;
        for (const binding of this.bindings) binding.updateSource(name, value);
        this.notifyPropertyChange(name, value, oldValue);
    }

    updateStyles() {
        const rules = [...Application.cssRules];
        for (let view = this; view; view = view.parent) rules.push(...view.cssRules);
        const old = this.styles;
        this.styles = {};
        for (const [name, text] of Object.entries(getStyle(this, rules))) {
            const property = this.constructor.properties[name];
            if (property) this.styles[name] = property.parse ? property.parse(text) : text;
        }
        if (!this.desktop) return;
        for (const name of new Set([...Object.keys(old), ...Object.keys(this.styles)])) this.applyProperty(name);
        for (const child of this.children) child.updateStyles();
    }

    /** Calls the `tap` listeners of the first view having some, from this one up to the page. */
    raiseTap() {
        for (let view = this; view; view = view.parent) {
            if (view.onChildTap?.(this)) return;
            if (!view.hasListeners(View.tapEvent)) continue;
            if (view.isEnabled) view.notify({ eventName: View.tapEvent });
            return;
        }
    }

    focus() {
        this.desktop?.SetFocus();
        return this.isLoaded;
    }

    /** The colour behind the content of the view: wxWidgets has no transparent window. */
    get backdrop() {
        return this.backgroundColor ?? this.parent?.backdrop ?? 'white';
    }

    toPixels(value) {
        pixelsPerDip ||= this.desktop.FromDIP(1000) / 1000;
        return pixelsPerDip * (parseFloat(value) || 0);
    }

    /** A width or height in pixels: undefined if it is automatic. */
    #toLength(value, available) {
        if (undefined === value || 'auto' === value) return undefined;
        if (!`${value}`.endsWith('%')) return this.toPixels(value);
        return Infinity === available ? undefined : (available * parseFloat(value)) / 100;
    }

    /** The four sides of `margin` or `padding`, in pixels. */
    #getSides(name) {
        const parts = `${this[name] ?? 0}`.split(/[\s,]+/);
        const [top, right = top, bottom = top, left = right] = parts;
        return SIDES.map((side, i) => this.toPixels(this[name + side] ?? [top, right, bottom, left][i]));
    }

    /** Space between the edges of the view and its content. */
    get insets() {
        const border = this.toPixels(this.borderWidth);
        return this.#getSides('padding').map((padding) => padding + border);
    }

    /** Asks for a new layout of the window, once the current changes are done. */
    requestLayout() {
        if (this.parent) {
            this.parent.requestLayout();
            return;
        }
        if (!this.desktop || this.#isLayoutRequested) return;
        this.#isLayoutRequested = true;
        setImmediate(() => {
            this.#isLayoutRequested = false;
            this.layoutRoot();
        });
    }

    /** Lays out all the views of the window. */
    layoutRoot() {
        if (this.parent) {
            this.parent.layoutRoot();
            return;
        }
        if (!this.desktop?.IsAlive()) return;
        View.forgetSizes();
        pixelsPerDip = 0;
        const { width, height } = this.desktop.GetParent().GetClientSize();
        this.place(0, 0, width, height);
    }

    /** Forgets the sizes already measured, after a change in the content of the views. */
    static forgetSizes() {
        layoutPass++;
    }

    /** Size in pixels that the view would like, including its margins. */
    measure(width = Infinity, height = Infinity) {
        if (!this.desktop || 'collapse' === this.visibility || 'collapsed' === this.visibility) return { width: 0, height: 0 };
        if (layoutPass !== this.#pass) this.#measured.clear();
        this.#pass = layoutPass;
        const key = `${width}:${height}`;
        if (!this.#measured.has(key)) this.#measured.set(key, this.#measure(width, height));
        return this.#measured.get(key);
    }

    #measure(width, height) {
        const [top, right, bottom, left] = this.#getSides('margin');
        const [padTop, padRight, padBottom, padLeft] = this.insets;
        const ownWidth = this.#toLength(this.width, width);
        const ownHeight = this.#toLength(this.height, height);
        const horizontal = padLeft + padRight;
        const vertical = padTop + padBottom;
        const content = this.measureContent(
            Math.max(0, (ownWidth ?? width - left - right) - horizontal),
            Math.max(0, (ownHeight ?? height - top - bottom) - vertical),
        );
        return {
            width: Math.max(ownWidth ?? content.width + horizontal, this.toPixels(this.minWidth)) + left + right,
            height: Math.max(ownHeight ?? content.height + vertical, this.toPixels(this.minHeight)) + top + bottom,
        };
    }

    /** Places the view in the room given by its parent, in pixels. */
    place(x, y, width, height) {
        if (!this.desktop) return;
        const [top, right, bottom, left] = this.#getSides('margin');
        const size = this.measure(width, height);
        const align = (alignment, length, available, desired, before, after) => {
            const isStretched = 'stretch' === alignment && undefined === this.#toLength(length, available);
            const outer = isStretched ? available : Math.min(desired, available);
            return [before + (available - outer) * ALIGNMENTS[alignment], Math.max(0, outer - before - after)];
        };
        const [dx, ownWidth] = align(this.horizontalAlignment, this.width, width, size.width, left, right);
        const [dy, ownHeight] = align(this.verticalAlignment, this.height, height, size.height, top, bottom);
        const position = [Math.round(x + dx), Math.round(y + dy)];
        const extent = [Math.round(ownWidth), Math.round(ownHeight)];
        this.desktop.SetPosition(position);
        this.desktop.SetSize(extent);
        this.bounds = { x: position[0], y: position[1], width: extent[0], height: extent[1] };
        this.#placeInside(ownWidth, ownHeight);
    }

    /** Places the content of a view whose wxWindow already has its size, given by the one of its parent. */
    fill() {
        if (!this.desktop) return;
        const { width, height } = this.desktop.GetSize();
        this.#placeInside(width, height);
    }

    #placeInside(width, height) {
        this.actualSize = { width, height };
        const [top, right, bottom, left] = this.insets;
        this.placeContent(left, top, Math.max(0, width - left - right), Math.max(0, height - top - bottom));
    }

    getActualSize() {
        const { width = 0, height = 0 } = this.actualSize ?? {};
        const scale = this.desktop ? this.toPixels(1) : 1;
        return { width: width / scale, height: height / scale };
    }

    /** Size in pixels of the content: the best size of the wxWindow, by default. */
    measureContent() {
        return this.desktop.GetBestSize();
    }

    placeContent() {}
}

const applyFont = (view) => view.applyFont();
const applyVisibility = (view) => view.desktop.Show('visible' === view.visibility && 0 < view.opacity);
const text = { affectsLayout: true };
const side = (name) => Object.fromEntries(SIDES.map((suffix) => [name + suffix, { affectsLayout: true }]));

View.prototype.applyFont = function () {
    this.desktop.SetFont(getFont(this));
};

defineProperties(View, {
    id: {},
    className: { apply: (view) => view.updateStyles() },
    width: text,
    height: text,
    minWidth: text,
    minHeight: text,
    margin: text,
    padding: text,
    ...side('margin'),
    ...side('padding'),
    row: { default: 0, parse: Number, affectsLayout: true },
    col: { default: 0, parse: Number, affectsLayout: true },
    rowSpan: { default: 1, parse: Number, affectsLayout: true },
    colSpan: { default: 1, parse: Number, affectsLayout: true },
    splitRole: { affectsLayout: true },
    dock: { default: 'left', affectsLayout: true },
    order: { default: 1, parse: Number, affectsLayout: true },
    flexGrow: { default: 0, parse: Number, affectsLayout: true },
    flexShrink: { default: 1, parse: Number, affectsLayout: true },
    alignSelf: { default: 'auto', affectsLayout: true },
    left: text,
    top: text,
    horizontalAlignment: { default: 'stretch', affectsLayout: true },
    verticalAlignment: { default: 'stretch', affectsLayout: true },
    visibility: { default: 'visible', affectsLayout: true, apply: applyVisibility },
    opacity: { default: 1, parse: Number, apply: applyVisibility },
    isEnabled: { default: true, parse: toBoolean, apply: (view, value) => view.desktop.Enable(value) },
    color: { inherited: true, apply: (view, value) => view.applyColor(value) },
    backgroundColor: { apply: (view) => view.applyBackground() },
    borderWidth: { default: 0, affectsLayout: true },
    borderColor: { default: 'black', apply: (view) => view.desktop.Refresh() },
    borderRadius: { default: 0, apply: (view) => view.desktop.Refresh() },
    fontFamily: { inherited: true, affectsLayout: true, apply: applyFont },
    fontSize: { default: 14, inherited: true, parse: parseFloat, affectsLayout: true, apply: applyFont },
    fontWeight: { default: 'normal', inherited: true, affectsLayout: true, apply: applyFont },
    fontStyle: { default: 'normal', inherited: true, affectsLayout: true, apply: applyFont },
    textDecoration: { default: 'none', inherited: true, affectsLayout: true, apply: applyFont },
});

Object.assign(View.prototype, {
    applyColor(value) {
        this.desktop.SetForegroundColour(value);
        this.desktop.Refresh();
    },
    applyBackground() {
        this.desktop.SetBackgroundColour(this.backgroundColor);
        this.desktop.Refresh();
    },
});

/** `class` is the name used in XML. */
Object.defineProperty(View.prototype, 'class', {
    get() {
        return this.className;
    },
    set(value) {
        this.className = value;
    },
});
