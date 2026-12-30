import path from 'node:path';
import wx from 'wx-node';
import { Builder } from './builder.js';
import { getChannels } from './color.js';
import { parseCss } from './css.js';
import { appFolder, readCss } from './files.js';
import { Observable } from './observable.js';

class DesktopApplication extends Observable {
    launchEvent = 'launch';
    displayedEvent = 'displayed';
    suspendEvent = 'suspend';
    backgroundEvent = 'background';
    foregroundEvent = 'foreground';
    resumeEvent = 'resume';
    exitEvent = 'exit';
    systemAppearanceChangedEvent = 'systemAppearanceChanged';

    /** Title, and size in DIPs, of the window. */
    windowOptions = { title: path.basename(appFolder), width: 420, height: 720 };
    cssRules = [];
    #rootView;
    #window;
    #resources = {};
    #isSuspended = false;
    #appearance = null;
    #isAppearanceForced = false;

    /** Opens the window of the app, showing the module `entry.moduleName`. */
    run(entry) {
        const app = new wx.wxApp();
        app.OnInit = () => {
            this.cssRules = [...parseCss(readCss('app')), ...this.cssRules];
            this.#applyWindowOptionsFromCss();
            const { title, width, height, style } = this.windowOptions;
            this.#window = new wx.wxFrame(null, wx.wxID_ANY, title, wx.DefaultPosition, wx.DefaultSize, style);
            this.#window.SetClientSize([this.#window.FromDIP(width), this.#window.FromDIP(height)]);
            if (this.windowOptions.transparent && this.windowOptions.transparent < 1) this.#window.SetTransparent(Math.round(255 * this.windowOptions.transparent));
            this.#window.Bind(wx.wxEVT_SIZE, () => this.#rootView?.layoutRoot());
            this.#window.Bind(wx.wxEVT_CLOSE_WINDOW, (event) => {
                event.Skip();
                this.#setSuspended(true);
                this.#rootView?.detach();
                this.notify({ eventName: this.exitEvent });
            });
            this.#window.Bind(wx.wxEVT_ICONIZE, (event) => {
                event.Skip();
                this.#setSuspended(this.#window.IsIconized());
            });
            this.#window.Bind(wx.wxEVT_ACTIVATE, (event) => {
                event.Skip();
                if (!this.#isAppearanceForced) this.#setAppearance(this.#readAppearance());
            });
            this.#appearance ??= this.#readAppearance();
            this.notify({ eventName: this.launchEvent });
            this.resetRootView(entry);
            this.#window.Show();
            if (this.windowOptions.x !== undefined || this.windowOptions.y !== undefined || this.windowOptions.center) {
                const { x, y, width, height, center } = this.windowOptions;
                if (center) this.#centre();
                else if (x !== undefined || y !== undefined) {
                    const position = this.#window.GetPosition();
                    this.#window.SetPosition([x ?? position.x, y ?? position.y]);
                }
            }
            if (this.windowOptions.draggable) this.#makeDraggable();
            for (const eventName of [this.displayedEvent, this.foregroundEvent, this.resumeEvent]) this.notify({ eventName });
            return true;
        };
        app.MainLoop();
    }

    /** Makes the window draggable by clicking and dragging anywhere on it (useful without a title bar). */
    #makeDraggable() {
        const bind = (native) => {
            let dragging = false;
            let startX = 0;
            let startY = 0;
            native.Bind(wx.wxEVT_LEFT_DOWN, (event) => {
                dragging = true;
                [startX, startY] = event.GetPosition();
                native.CaptureMouse();
                event.Skip();
            });
            native.Bind(wx.wxEVT_LEFT_UP, (event) => {
                dragging = false;
                if (native.HasCapture()) native.ReleaseMouse();
            });
            native.Bind(wx.wxEVT_MOTION, (event) => {
                if (!dragging) return;
                const [x, y] = event.GetPosition();
                const [cx, cy] = this.#window.GetPosition();
                this.#window.Move(cx + (x - startX), cy + (y - startY));
            });
        };
        bind(this.#window);
        const walk = (view) => {
            if (view.desktop) bind(view.desktop);
            for (const child of view.children) walk(child);
        };
        walk(this.#rootView);
    }

    /** Reads `--window-*` CSS custom properties from the style sheet and applies them to `windowOptions`. */
    #applyWindowOptionsFromCss() {
        const style = { ...this.windowOptions };
        let minimize = true;
        let maximize = true;
        let close = true;
        let caption = true;
        let resizable = true;
        let transparent = 1;
        let draggable = null;
        for (const rule of this.cssRules) {
            for (const [name, value] of Object.entries(rule.values ?? {})) {
                if ('--window-title' === name) style.title = value;
                else if ('--window-width' === name) style.width = parseFloat(value);
                else if ('--window-height' === name) style.height = parseFloat(value);
                else if ('--window-buttons' === name) {
                    const list = String(value).split(/[\s,]+/).map((b) => b.toLowerCase());
                    if (list.includes('none')) { minimize = false; maximize = false; close = false; }
                    else {
                        if (!list.includes('minimize') && !list.includes('all')) minimize = false;
                        if (!list.includes('maximize') && !list.includes('all')) maximize = false;
                        if (!list.includes('close') && !list.includes('all')) close = false;
                    }
                } else if ('--window-title-bar' === name) {
                    caption = 'hide' !== String(value).toLowerCase();
                } else if ('--window-resizable' === name) {
                    resizable = 'false' !== String(value).toLowerCase();
                } else if ('--window-transparency' === name) {
                    transparent = Math.min(1, Math.max(0, parseFloat(value)));
                } else if ('--window-draggable' === name) {
                    draggable = 'true' === String(value).toLowerCase();
                } else if ('--window-center' === name) {
                    style.center = 'true' === String(value).toLowerCase();
                } else if ('--window-x' === name) {
                    style.x = parseFloat(value);
                } else if ('--window-y' === name) {
                    style.y = parseFloat(value);
                }
            }
        }
        if (null === draggable) draggable = !caption;
        let winStyle = !caption ? wx.wxBORDER_NONE : wx.wxDEFAULT_FRAME_STYLE;
        if (!caption) {
            winStyle &= ~wx.wxCAPTION;
            if (!resizable) winStyle &= ~wx.wxRESIZE_BORDER;
        }
        if (!resizable && caption) winStyle &= ~wx.wxRESIZE_BORDER;
        if (!minimize) winStyle &= ~wx.wxMINIMIZE_BOX;
        if (!maximize) winStyle &= ~wx.wxMAXIMIZE_BOX;
        if (!close) winStyle &= ~wx.wxCLOSE_BOX;
        style.style = winStyle;
        style.transparent = transparent;
        style.captionHidden = !caption;
        style.draggable = draggable;
        this.windowOptions = style;
    }

    /** Centres the window on its screen, when wx-node exposes the method. */
    #centre() {
        const centre = this.#window?.Centre ?? this.#window?.Center;
        if (typeof centre === 'function') centre.call(this.#window);
    }

    /** The app is suspended while its window is minimized, and before the end. */
    #setSuspended(isSuspended) {
        if (isSuspended === this.#isSuspended) return;
        this.#isSuspended = isSuspended;
        const names = isSuspended ? [this.suspendEvent, this.backgroundEvent] : [this.foregroundEvent, this.resumeEvent];
        for (const eventName of names) this.notify({ eventName });
    }

    get inBackground() {
        return this.#isSuspended;
    }

    /** The theme of the native controls: `light`, `dark`, or null before `run()`. */
    systemAppearance() {
        return this.#appearance;
    }
    /** Chooses the theme of the styles, instead of the one of the native controls. */
    setSystemAppearance(value) {
        this.#isAppearanceForced = true;
        this.#setAppearance(value);
    }
    #setAppearance(value) {
        if (value === this.#appearance) return;
        this.#appearance = value;
        this.#updateStyles();
        this.notify({ eventName: this.systemAppearanceChangedEvent, newValue: value });
    }
    #readAppearance() {
        const [, ...channels] = getChannels(this.#window.GetBackgroundColour());
        return 128 > Math.max(...channels) ? 'dark' : 'light';
    }

    /** The CSS classes of the pages at the root of a window. */
    get rootClasses() {
        return ['ns-root', 'ns-desktop', ...(this.#appearance ? [`ns-${this.#appearance}`] : [])].join(' ');
    }

    getRootView() {
        return this.#rootView;
    }

    resetRootView(entry) {
        this.#rootView?.detach();
        this.#rootView = Builder.createViewFromEntry('string' === typeof entry ? { moduleName: entry } : entry);
        this.#rootView.attach(this.#window);
        this.#rootView.layoutRoot();
    }

    /** The converters and other values that all the bindings can use. */
    getResources() {
        return this.#resources;
    }
    setResources(resources) {
        this.#resources = resources;
    }

    /** Adds rules to the styles of the app. */
    addCss(text) {
        this.cssRules = [...this.cssRules, ...parseCss(text)];
        this.#updateStyles();
    }
    #updateStyles() {
        for (const view of [this.#rootView, ...this.modals.map((modal) => modal.view)]) view?.updateStyles();
    }

    /** The open modal pages, the last one on top: { dialog, view }. */
    modals = [];

    /** The window in which the user is working. */
    get activeWindow() {
        return this.modals.at(-1)?.dialog ?? this.#window;
    }

    /** The wxFrame of the app. */
    get desktop() {
        return this.#window;
    }
}

export const Application = new DesktopApplication();
