import { pathToFileURL } from 'node:url';
import wx from 'wx-node';
import { resolveFile } from '../files.js';
import { defineProperties } from './property.js';
import { View } from './view.js';

/** Simple HTML, without scripts. Its links do nothing. */
export class HtmlView extends View {
    createNative(parent) {
        const window = new wx.wxHtmlWindow(parent);
        window.Bind(wx.wxEVT_HTML_LINK_CLICKED, () => {});
        return window;
    }

    /** The height of the text depends on the width of the window. */
    measureContent(width) {
        if (Infinity === width) return this.desktop.GetBestSize();
        this.desktop.SetSize([Math.round(width), 1]);
        return { width, height: this.desktop.GetVirtualSize().height };
    }
}

/** The web engine of the system. */
export class WebView extends View {
    static loadStartedEvent = 'loadStarted';
    static loadFinishedEvent = 'loadFinished';

    createNative(parent) {
        const view = new wx.wxWebView(parent);
        const notify = (eventName, error) => this.notify({ eventName, url: view.GetCurrentURL(), error });
        view.Bind(wx.wxEVT_WEBVIEW_NAVIGATING, (event) => {
            event.Skip();
            notify(WebView.loadStartedEvent);
        });
        view.Bind(wx.wxEVT_WEBVIEW_LOADED, () => notify(WebView.loadFinishedEvent));
        view.Bind(wx.wxEVT_WEBVIEW_ERROR, (event) => notify(WebView.loadFinishedEvent, event.GetString()));
        return view;
    }

    /** `src` is an address, a file of the app or some HTML. */
    load(src) {
        if (/^\s*</.test(src)) this.desktop.SetPage(src);
        else if (/^[a-z]+:/i.test(src) && !/^[a-z]:[\\/]/i.test(src)) this.desktop.LoadURL(src);
        else this.desktop.LoadURL(pathToFileURL(resolveFile(src)).href);
    }

    get canGoBack() {
        return this.desktop.CanGoBack();
    }
    get canGoForward() {
        return this.desktop.CanGoForward();
    }
    goBack() {
        this.desktop.GoBack();
    }
    goForward() {
        this.desktop.GoForward();
    }
    reload() {
        this.desktop.Reload();
    }
    stopLoading() {
        this.desktop.Stop();
    }

    /** Takes the room there is, as a page has no size of its own. */
    measureContent(width, height) {
        return { width: Infinity === width ? 0 : width, height: Infinity === height ? 0 : height };
    }
}

defineProperties(HtmlView, { html: { affectsLayout: true, apply: (view, html) => view.desktop.SetPage(html) } });
defineProperties(WebView, { src: { apply: (view, src) => view.load(src) } });
