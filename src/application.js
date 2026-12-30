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
            const { title, width, height } = this.windowOptions;
            this.#window = new wx.wxFrame(null, wx.wxID_ANY, title);
            this.#window.SetClientSize([this.#window.FromDIP(width), this.#window.FromDIP(height)]);
            this.#window.Bind(wx.wxEVT_SIZE, () => this.#rootView?.layoutRoot());
            this.#window.Bind(wx.wxEVT_CLOSE_WINDOW, (event) => {
                event.Skip();
                this.#setSuspended(true);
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
            this.cssRules = [...parseCss(readCss('app')), ...this.cssRules];
            this.notify({ eventName: this.launchEvent });
            this.resetRootView(entry);
            this.#window.Show();
            for (const eventName of [this.displayedEvent, this.foregroundEvent, this.resumeEvent]) this.notify({ eventName });
            return true;
        };
        app.MainLoop();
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
