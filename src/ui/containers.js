import wx from 'wx-node';
import { View } from './view.js';

/** Layout properties that a ProxyViewContainer gives to its children. */
const PROXIED = ['row', 'col', 'rowSpan', 'colSpan', 'dock', 'left', 'top'];

/** Shows a wxWindow made by the app, in a `creatingView` listener: `args.view = new wx.wxPanel(args.context)`. */
export class Placeholder extends View {
    static creatingViewEvent = 'creatingView';

    createNative(parent) {
        const args = { eventName: Placeholder.creatingViewEvent, view: null, context: parent };
        this.notify(args);
        return args.view ?? new wx.wxPanel(parent);
    }
}

/** Groups views without a wxWindow: the layout above places them as its own children. */
export class ProxyViewContainer extends View {
    isProxy = true;
    #nativeParent = null;

    attach(parent) {
        this.updateStyles();
        for (const child of this.children) child.attach(parent);
        this.#nativeParent = parent;
        this.notify({ eventName: 'loaded' });
    }

    detach() {
        for (const child of this.children) child.detach();
        this.#nativeParent = null;
    }

    forgetNative() {
        super.forgetNative();
        this.#nativeParent = null;
    }

    insertChild(view, index) {
        super.insertChild(view, index);
        for (const name of PROXIED) if (undefined !== this.values[name]) view[name] = this.values[name];
        if (this.#nativeParent) View.withoutPainting(this.#nativeParent, () => view.attach(this.#nativeParent));
    }

    applyProperty(name) {
        super.applyProperty(name);
        if (PROXIED.includes(name)) for (const child of this.children) child[name] = this[name];
    }

    updateStyles() {
        super.updateStyles();
        if (this.#nativeParent) for (const child of this.children) child.updateStyles();
    }
}
