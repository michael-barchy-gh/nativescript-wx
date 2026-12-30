import wx from 'wx-node';
import { Application } from '../application.js';
import { getAlpha, mixColors } from '../color.js';
import { getStyle } from '../css.js';
import { Observable } from '../observable.js';
import { Animation } from './animation.js';
import { borderProperties, getBorderWidths } from './borders.js';
import { getGradientColor } from './background.js';
import { effectProperties, refreshEffects } from './box.js';
import { getFont } from './font.js';
import { getEventNames, listenToPointer, sendGesture } from './gestures.js';
import { playKeyframes } from './keyframes.js';
import { convertLength, FixedLength, Length, parseSides, PercentLength } from './length.js';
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
    /** The states of the view in CSS, such as `highlighted`. */
    cssPseudoClasses = new Set();
    cssRules = [];
    parent = null;
    /** The wxWindow of the view. */
    desktop = null;
    /** The first colours of the wxWindow, once it has other ones. */
    nativeBackground = null;
    nativeColor = null;

    /** Whether a press goes on outside the window. Not for the native controls which use the mouse. */
    capturesMouse = false;

    #context;
    #measured = new Map();
    #pass = 0;
    #isLayoutRequested = false;
    /** Room given by the parent, in pixels. */
    #available = { width: 0, height: 0 };
    /** Position added by the translation and the scale, in pixels. */
    #shift = { x: 0, y: 0 };
    #stopKeyframes = null;
    #keyframesKey = '';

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
        const isContext = ({ name }) => 'bindingContext' === name;
        for (const binding of this.bindings.filter(isContext)) binding.setContext(this.parent?.bindingContext);
        for (const binding of this.bindings) if (!isContext(binding)) binding.setContext(this.bindingContext);
        for (const child of this.children) child.updateBindings();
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
        listenToPointer(this);
        this.applyFont();
        for (const [name, { apply, default: defaultValue }] of Object.entries(this.constructor.properties)) {
            if (!apply || applyFont === apply || 'className' === name || defaultValue === this[name]) continue;
            apply(this, this[name]);
        }
        for (const child of this.children) child.attach(this.getNativeParent(child));
        if (1 > this.opacity) this.applyOpacity();
        this.#updateKeyframes();
        this.notify({ eventName: 'loaded' });
    }

    /** The wxWindow containing the one of a child. */
    getNativeParent() {
        return this.desktop;
    }

    /** Also accepts `GestureTypes.tap`. */
    on(names, ...args) {
        super.on(getEventNames(names), ...args);
    }
    off(names, ...args) {
        super.off(getEventNames(names), ...args);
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
        this.#stopKeyframes?.();
        this.#stopKeyframes = null;
        this.#keyframesKey = '';
        this.nativeBackground = null;
        this.nativeColor = null;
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

    /** The styles of the app, then those of the page, and those of the closest views: the last one wins. */
    get #rules() {
        const rules = [];
        for (let view = this; view; view = view.parent) rules.unshift(...view.cssRules);
        return [...Application.cssRules, ...rules];
    }

    /** Starts the CSS animation of the view, if it is not the same as before. */
    #updateKeyframes() {
        const key = ANIMATION_PROPERTIES.map((name) => this[name]).join('|');
        if (key === this.#keyframesKey) return;
        this.#stopKeyframes?.();
        this.#keyframesKey = key;
        this.#stopKeyframes = playKeyframes(this, this.#rules);
    }

    addPseudoClass(name) {
        this.cssPseudoClasses.add(name);
        this.refreshState(name);
    }
    deletePseudoClass(name) {
        if (this.cssPseudoClasses.delete(name)) this.refreshState(name);
    }

    /** Finds the styles again if some of them depend on a state. */
    refreshState(name) {
        if (this.desktop && this.#rules.some(({ states }) => states?.includes(name))) this.updateStyles();
    }

    updateStyles() {
        const old = this.styles;
        this.styles = {};
        for (const [name, text] of Object.entries(getStyle(this, this.#rules))) {
            const property = this.constructor.properties[name];
            try {
                if (property) this.styles[name] = property.parse ? property.parse(text) : text;
                else if ('--' === name.slice(0, 2)) this.styles[name] = text;
            } catch (error) {
                console.warn(`CSS: ${name} of ${this.constructor.name}: ${error.message}`);
            }
        }
        if (!this.desktop) return;
        for (const name of new Set([...Object.keys(old), ...Object.keys(this.styles)])) {
            if (old[name] !== this.styles[name]) this.applyProperty(name);
        }
        this.#updateKeyframes();
        for (const child of this.children) child.updateStyles();
    }

    /**
     * Calls the `tap` listeners of the first view having some, from this one up to the page.
     * @param point position of the mouse on the screen, if any
     */
    raiseTap(point) {
        for (let view = this; view; view = view.parent) {
            if (view.onChildTap?.(this)) return;
            if (!view.hasListeners(View.tapEvent)) continue;
            sendGesture(view, View.tapEvent, point);
            return;
        }
    }

    /** Animates `translate`, `scale`, `opacity`, `backgroundColor`, `width` or `height`. */
    animate(definition) {
        return this.createAnimation(definition).play();
    }
    createAnimation(definition) {
        return new Animation([{ ...definition, target: this }]);
    }

    /** The colour of something in the view, mixed with the ones behind: a wxWindow cannot be translucent. */
    fade(color) {
        const alpha = getAlpha(color);
        let shown = 1 > alpha ? mixColors(this.parent?.plainBackdrop ?? 'white', color, alpha) : color;
        for (let view = this; view; view = view.parent) {
            if (1 > view.opacity) shown = mixColors(view.parent?.plainBackdrop ?? 'white', shown, view.opacity);
        }
        return shown;
    }

    /** The background of the view, a gradient being replaced by the colour in its middle. */
    get solidColor() {
        return getGradientColor(this.backgroundImage) ?? this.backgroundColor;
    }

    /** The colour behind the content, if all the views were opaque. */
    get plainBackdrop() {
        return this.solidColor ?? this.parent?.plainBackdrop ?? 'white';
    }

    /** False if gestures are disabled on the view, or on one of those around it. */
    get isInteractive() {
        return this.isEnabled && this.isUserInteractionEnabled && (this.parent?.isInteractive ?? true);
    }

    focus() {
        this.desktop?.SetFocus();
        return this.isLoaded;
    }

    /** The colour behind the content of the view: wxWidgets has no transparent window. */
    get backdrop() {
        return this.solidColor ? this.fade(this.solidColor) : (this.parent?.backdrop ?? 'white');
    }

    /**
     * Turns a length into pixels: 0 if it is automatic.
     * @param available room for a percentage, in pixels
     */
    toPixels(length, available = 0) {
        pixelsPerDip ||= this.desktop.FromDIP(1000) / 1000;
        return convertLength(PercentLength.parse(length), pixelsPerDip, 0, Infinity === available ? 0 : available);
    }

    /** Turns a length into DIPs. `name` tells the direction: a percentage is a part of the room given by the parent. */
    toDips(length, name) {
        const available = this.#available[/width|x$/i.test(name) ? 'width' : 'height'];
        return this.toPixels(length, available) / this.toPixels(1);
    }

    /** A width or height in pixels: undefined if it is automatic. */
    #toLength(value, available) {
        if (undefined === value || 'auto' === value || ('%' === value.unit && Infinity === available)) return undefined;
        return this.toPixels(value, available);
    }

    /** The four sides of `margin` or `padding`, in pixels. */
    #getSides(name, width, height) {
        const lengths = parseSides(this[name] ?? 0);
        return SIDES.map((side, i) => this.toPixels(this[name + side] ?? lengths[i], i % 2 ? width : height));
    }

    /** Space between the edges of the view and its content. */
    get insets() {
        const borders = getBorderWidths(this);
        return this.#getSides('padding').map((padding, i) => padding + borders[i]);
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
        refreshEffects(this);
    }

    /** Forgets the sizes already measured, after a change in the content of the views. */
    static forgetSizes() {
        layoutPass++;
    }

    get isCollapsed() {
        return this.hidden || ['collapse', 'collapsed'].includes(this.visibility);
    }

    /** Size in pixels that the view would like, including its margins. */
    measure(width = Infinity, height = Infinity) {
        if (!this.desktop || this.isCollapsed) return { width: 0, height: 0 };
        if (layoutPass !== this.#pass) this.#measured.clear();
        this.#pass = layoutPass;
        const key = `${width}:${height}`;
        if (!this.#measured.has(key)) this.#measured.set(key, this.#measure(width, height));
        return this.#measured.get(key);
    }

    #measure(width, height) {
        const [top, right, bottom, left] = this.#getSides('margin', width, height);
        const [padTop, padRight, padBottom, padLeft] = this.insets;
        const ownWidth = this.#toLength(this.width, width);
        const ownHeight = this.#toLength(this.height, height);
        const maxWidth = this.#toLength(this.maxWidth, width) ?? Infinity;
        const maxHeight = this.#toLength(this.maxHeight, height) ?? Infinity;
        const horizontal = padLeft + padRight;
        const vertical = padTop + padBottom;
        const content = this.measureContent(
            Math.max(0, Math.min(ownWidth ?? width - left - right, maxWidth) - horizontal),
            Math.max(0, Math.min(ownHeight ?? height - top - bottom, maxHeight) - vertical),
        );
        return {
            width: Math.max(Math.min(ownWidth ?? content.width + horizontal, maxWidth), this.toPixels(this.minWidth, width)) + left + right,
            height: Math.max(Math.min(ownHeight ?? content.height + vertical, maxHeight), this.toPixels(this.minHeight, height)) + top + bottom,
        };
    }

    /** Places the view in the room given by its parent, in pixels. */
    place(x, y, width, height) {
        if (!this.desktop) return;
        this.#available = { width, height };
        const [top, right, bottom, left] = this.#getSides('margin', width, height);
        const size = this.measure(width, height);
        const align = (alignment, length, max, available, desired, before, after) => {
            const isStretched = 'stretch' === alignment && undefined === this.#toLength(length, available);
            const limit = (this.#toLength(max, available) ?? Infinity) + before + after;
            const outer = Math.min(isStretched ? Math.max(limit, desired) : desired, available);
            return [before + (available - outer) * ALIGNMENTS[alignment], Math.max(0, outer - before - after)];
        };
        const [dx, ownWidth] = align(this.horizontalAlignment, this.width, this.maxWidth, width, size.width, left, right);
        const [dy, ownHeight] = align(this.verticalAlignment, this.height, this.maxHeight, height, size.height, top, bottom);
        this.#shift = this.#getShift(ownWidth, ownHeight);
        const position = [Math.round(x + dx) + this.#shift.x, Math.round(y + dy) + this.#shift.y];
        const extent = [Math.round(ownWidth * this.scaleX), Math.round(ownHeight * this.scaleY)];
        this.desktop.SetPosition(position);
        this.desktop.SetSize(extent);
        this.bounds = { x: position[0], y: position[1], width: extent[0], height: extent[1] };
        this.#placeInside(ownWidth * this.scaleX, ownHeight * this.scaleY);
        this.actualSize = { width: ownWidth, height: ownHeight };
    }

    /** The view is scaled around its centre. */
    #getShift(width, height) {
        return {
            x: Math.round(this.toPixels(this.translateX) + (width * (1 - this.scaleX)) / 2),
            y: Math.round(this.toPixels(this.translateY) + (height * (1 - this.scaleY)) / 2),
        };
    }

    /** Applies a new translation without a layout, from the current position: a list or a ScrollView may have moved the view. */
    translate() {
        if (!this.actualSize) return;
        const { x, y } = this.desktop.GetPosition();
        const shift = this.#getShift(this.actualSize.width, this.actualSize.height);
        this.desktop.SetPosition([x + shift.x - this.#shift.x, y + shift.y - this.#shift.y]);
        this.#shift = shift;
        refreshEffects(this);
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

const ANIMATION_PROPERTIES = [
    'animation',
    'animationName',
    'animationDuration',
    'animationTimingFunction',
    'animationDelay',
    'animationIterationCount',
    'animationDirection',
    'animationFillMode',
];

const applyFont = (view) => view.applyFont();
const applyEnabled = (view, value) => {
    view.desktop.Enable(value);
    view.refreshState('disabled');
};
const applyVisibility = (view) => view.desktop.Show('visible' === view.visibility && !view.hidden && 0 < view.opacity);
const textStyle = { inherited: true, affectsLayout: true, apply: (view) => view.showText?.() };
const length = { parse: Length.parse, affectsLayout: true };
const side = (name) => Object.fromEntries(SIDES.map((suffix) => [name + suffix, length]));

/** As on mobile, only `rem` is a unit here: `14px` is 14. */
const parseFontSize = (text) => (text.trim().endsWith('rem') ? Length.parse(text) : parseFloat(text));

/** Checks the four sides, but keeps their text. */
const sides = {
    affectsLayout: true,
    parse(text) {
        parseSides(text);
        return text;
    },
};

View.prototype.applyFont = function () {
    this.desktop.SetFont(getFont(this));
};

defineProperties(View, {
    id: {},
    className: { apply: (view) => view.updateStyles() },
    width: length,
    height: length,
    minWidth: length,
    minHeight: length,
    maxWidth: length,
    maxHeight: length,
    margin: sides,
    padding: sides,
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
    left: length,
    top: length,
    horizontalAlignment: { default: 'stretch', affectsLayout: true },
    verticalAlignment: { default: 'stretch', affectsLayout: true },
    visibility: { default: 'visible', affectsLayout: true, apply: applyVisibility },
    hidden: { default: false, parse: toBoolean, affectsLayout: true, apply: applyVisibility },
    opacity: { default: 1, parse: Number, apply: (view) => view.applyOpacity() },
    translateX: { default: 0, parse: FixedLength.parse, apply: (view) => view.translate() },
    translateY: { default: 0, parse: FixedLength.parse, apply: (view) => view.translate() },
    scaleX: { default: 1, parse: Number, affectsLayout: true },
    scaleY: { default: 1, parse: Number, affectsLayout: true },
    rotate: { default: 0, parse: parseFloat },
    ...Object.fromEntries(ANIMATION_PROPERTIES.map((name) => [name, {}])),
    isUserInteractionEnabled: { default: true, parse: toBoolean },
    isEnabled: { default: true, parse: toBoolean, apply: applyEnabled },
    color: { inherited: true, apply: (view, value) => view.applyColor(value) },
    backgroundColor: { apply: (view) => view.applyBackground() },
    ...borderProperties,
    ...effectProperties,
    textShadow: { inherited: true, apply: (view) => view.desktop.Refresh() },
    accessibilityLabel: { apply: (view) => view.applyAccessibility() },
    fontFamily: { inherited: true, affectsLayout: true, apply: applyFont },
    fontSize: { default: 14, inherited: true, parse: parseFontSize, affectsLayout: true, apply: applyFont },
    fontWeight: { default: 'normal', inherited: true, affectsLayout: true, apply: applyFont },
    fontStyle: { default: 'normal', inherited: true, affectsLayout: true, apply: applyFont },
    textDecoration: { default: 'none', inherited: true, affectsLayout: true, apply: applyFont },
    textAlignment: { inherited: true },
    textTransform: { ...textStyle, default: 'none' },
    whiteSpace: textStyle,
    letterSpacing: { ...textStyle, default: 0, parse: parseFloat },
    lineHeight: { ...textStyle, default: 0, parse: parseFloat },
});

Object.assign(View.prototype, {
    /** Without a colour, a native control takes back the one it had at first, as for its background. */
    applyColor(value) {
        this.nativeColor ??= this.desktop.GetForegroundColour();
        this.desktop.SetForegroundColour(value ? this.fade(value) : this.nativeColor);
        this.desktop.Refresh();
    },
    applyBackground() {
        if (!this.solidColor && !this.nativeBackground) return;
        this.nativeBackground ??= this.desktop.GetBackgroundColour();
        this.desktop.SetBackgroundColour(this.solidColor ? this.backdrop : this.nativeBackground);
        this.desktop.Refresh();
    },

    /** The native controls tell their own text. */
    applyAccessibility() {},

    applyOpacity() {
        applyVisibility(this);
        this.showColors();
    },
    showColors() {
        if (this.desktop) {
            this.applyBackground();
            this.applyColor(this.color ?? 'black');
        }
        for (const child of this.children) child.showColors();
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
