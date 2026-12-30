import { Binding } from '../binding.js';
import { parseCss } from '../css.js';
import { readCss } from '../files.js';
import { View } from './view.js';

/** Position in DIPs of a view, from a point in pixels of the screen. */
function getLocation(view, { x, y }) {
    if (!view.desktop) return undefined;
    const position = view.desktop.ClientToScreen([0, 0]);
    const scale = view.toPixels(1);
    return { x: (position.x - x) / scale, y: (position.y - y) / scale };
}

function getRoot(view) {
    let root = view;
    while (root.parent) root = root.parent;
    return root;
}

Object.assign(View.prototype, {
    /** Calls a function for each child, until it returns false. */
    eachChild(callback) {
        this.children.every((child) => false !== callback(child));
    },
    eachChildView(callback) {
        this.eachChild(callback);
    },

    getLocationOnScreen() {
        return getLocation(this, { x: 0, y: 0 });
    },
    getLocationInWindow() {
        return this.getLocationRelativeTo(getRoot(this));
    },
    /** Returns undefined if the views are not in the same window. */
    getLocationRelativeTo(view) {
        if (!view.desktop || getRoot(this) !== getRoot(view)) return undefined;
        return getLocation(this, view.desktop.ClientToScreen([0, 0]));
    },

    /** In pixels. */
    getMeasuredWidth() {
        return Math.round(this.actualSize?.width ?? 0);
    },
    getMeasuredHeight() {
        return Math.round(this.actualSize?.height ?? 0);
    },

    /** Adds rules to the styles of the view and of those inside it. */
    addCss(text) {
        this.cssRules = [...this.cssRules, ...parseCss(text)];
        if (this.desktop) this.updateStyles();
    },
    addCssFile(name) {
        this.addCss(readCss(name.replace(/\.css$/, '')));
    },
    changeCssFile(name) {
        this.cssRules = [];
        this.addCssFile(name);
    },

    /**
     * Follows a property of the binding context, or of another object.
     * @param options { sourceProperty, targetProperty, expression, twoWay }
     */
    bind({ sourceProperty, targetProperty, expression, twoWay }, context) {
        this.unbind(targetProperty);
        const binding = new Binding(this, targetProperty, { source: sourceProperty, expression, isTwoWay: twoWay, context });
        this.bindings.push(binding);
        this.updateBindings();
    },
    unbind(name) {
        const isKept = (binding) => name !== binding.name;
        for (const binding of this.bindings.filter((item) => !isKept(item))) {
            binding.fixedContext = undefined;
            binding.setContext(undefined);
        }
        this.bindings = this.bindings.filter(isKept);
    },
});

/** Other names of the properties of a GridLayout. */
for (const [alias, name] of Object.entries({ column: 'col', columnSpan: 'colSpan' })) {
    Object.defineProperty(View.prototype, alias, {
        get() {
            return this[name];
        },
        set(value) {
            this[name] = value;
        },
    });
}
