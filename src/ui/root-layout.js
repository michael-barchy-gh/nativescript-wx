import wx from 'wx-node';
import { Application } from '../application.js';
import { ContentView, GridLayout } from './layouts.js';
import { View } from './view.js';

const SHADE_OPACITY = 0.5;

const rootLayouts = [];

export const getRootLayout = () => rootLayouts.at(-1);
export const getRootLayoutById = (id) => rootLayouts.find((layout) => id === layout.id);

/**
 * Opens views above the others, without their animations. Each one is in a window without borders, which follows
 * the one of the app: wxWidgets does not support windows overlapping inside another one.
 */
export class RootLayout extends GridLayout {
    #popups = [];
    #shadeCover = null;
    /** The wxFrame of the shade cover and of the open views. */
    #frames = new Map();
    #owner = null;
    #onMove = (event) => {
        event.Skip();
        this.#placeFrames();
    };

    attach(parent) {
        rootLayouts.push(this);
        this.#owner = Application.activeWindow;
        this.#owner.Bind(wx.wxEVT_MOVE, this.#onMove);
        super.attach(parent);
    }

    forgetNative() {
        super.forgetNative();
        rootLayouts.splice(rootLayouts.indexOf(this), 1);
        if (this.#owner.IsAlive()) this.#owner.Unbind(wx.wxEVT_MOVE, this.#onMove);
        for (const view of [...this.#frames.keys()]) this.#destroyFrame(view);
    }

    get layoutChildren() {
        return super.layoutChildren.filter((child) => !this.#frames.has(child));
    }

    getNativeParent(view) {
        return this.#frames.get(view) ?? super.getNativeParent(view);
    }

    async open(view, options = {}) {
        if (!(view instanceof View)) throw new Error(`Invalid open view: ${view}`);
        if (this.children.includes(view)) throw new Error('The view has already been added to the root layout');
        if (options.shadeCover) await this.openShadeCover(options.shadeCover);
        this.#popups.push({ view, options });
        this.#openFrame(view);
        view.notify({ eventName: 'opened' });
    }

    async close(view) {
        if (!this.#popups.some((popup) => view === popup.view)) throw new Error('Unable to close popup: view not found');
        this.#popups = this.#popups.filter((popup) => view !== popup.view);
        const shade = this.#popups.findLast(({ options }) => options.shadeCover)?.options.shadeCover;
        if (shade) this.#paintShade(shade);
        else await this.closeShadeCover();
        this.#closeFrame(view);
        view.notify({ eventName: 'closed' });
    }

    async closeAll() {
        for (const { view } of [...this.#popups]) await this.close(view);
    }

    topmost() {
        return this.#popups.at(-1)?.view ?? null;
    }

    async bringToFront(view) {
        const popup = this.#popups.find((item) => view === item.view);
        if (!popup) throw new Error('The view is not open in the root layout');
        this.#popups = [...this.#popups.filter((item) => popup !== item), popup];
        this.#frames.get(view).Raise();
        if (popup.options.shadeCover) this.#paintShade(popup.options.shadeCover);
    }

    getShadeCover() {
        return this.#shadeCover;
    }

    async openShadeCover(options = {}) {
        if (!this.#shadeCover) {
            this.#shadeCover = new ContentView();
            this.#shadeCover.on(View.tapEvent, () => this.#onShadeTap());
            this.#openFrame(this.#shadeCover);
            for (const { view } of this.#popups) this.#frames.get(view).Raise();
        }
        this.#paintShade(options);
    }

    async closeShadeCover() {
        if (this.#shadeCover) this.#closeFrame(this.#shadeCover);
        this.#shadeCover = null;
    }

    #onShadeTap() {
        const popup = this.#popups.at(-1);
        if (popup && false !== popup.options.shadeCover?.tapToClose) this.close(popup.view);
    }

    #paintShade({ color = 'black', opacity = SHADE_OPACITY }) {
        this.#shadeCover.backgroundColor = `${color}`;
        this.#frames.get(this.#shadeCover).SetTransparent(Math.round(255 * opacity));
    }

    #openFrame(view) {
        if (!this.desktop) throw new Error('The root layout is not loaded');
        const style = wx.wxFRAME_FLOAT_ON_PARENT | wx.wxFRAME_NO_TASKBAR | wx.wxBORDER_NONE;
        const frame = new wx.wxFrame(this.#owner, wx.wxID_ANY, '', null, null, style);
        this.#frames.set(view, frame);
        this.addChild(view);
        this.layoutRoot();
        frame.Show();
    }

    #closeFrame(view) {
        this.removeChild(view);
        this.#destroyFrame(view);
    }

    /** Later, as an event handler of the view may be running. */
    #destroyFrame(view) {
        const frame = this.#frames.get(view);
        this.#frames.delete(view);
        if (!frame.IsAlive()) return;
        frame.Hide();
        setImmediate(() => frame.IsAlive() && frame.Destroy());
    }

    placeContent(x, y, width, height) {
        super.placeContent(x, y, width, height);
        this.#placeFrames();
    }

    /** Aligns the views in the whole layout, then moves their windows there. */
    #placeFrames() {
        if (!this.desktop?.IsAlive()) return;
        const { width, height } = this.desktop.GetClientSize();
        const origin = this.desktop.ClientToScreen([0, 0]);
        for (const [view, frame] of this.#frames) {
            view.place(0, 0, width, height);
            const { bounds } = view;
            frame.SetPosition([origin.x + bounds.x, origin.y + bounds.y]);
            frame.SetClientSize([bounds.width, bounds.height]);
            view.desktop.SetPosition([0, 0]);
        }
    }
}
