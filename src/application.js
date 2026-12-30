import path from 'node:path';
import wx from 'wx-node';
import { Builder } from './builder.js';
import { parseCss } from './css.js';
import { appFolder, readCss } from './files.js';
import { Observable } from './observable.js';

class DesktopApplication extends Observable {
    launchEvent = 'launch';
    exitEvent = 'exit';

    /** Title, and size in DIPs, of the window. */
    windowOptions = { title: path.basename(appFolder), width: 420, height: 720 };
    cssRules = [];
    #rootView;
    #window;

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
                this.notify({ eventName: this.exitEvent });
            });
            this.cssRules = parseCss(readCss('app'));
            this.notify({ eventName: this.launchEvent });
            this.resetRootView(entry);
            this.#window.Show();
            return true;
        };
        app.MainLoop();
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

    /** The windows of the open modal pages, the last one on top. */
    modals = [];

    /** The window in which the user is working. */
    get activeWindow() {
        return this.modals.at(-1) ?? this.#window;
    }

    /** The wxFrame of the app. */
    get desktop() {
        return this.#window;
    }
}

export const Application = new DesktopApplication();
