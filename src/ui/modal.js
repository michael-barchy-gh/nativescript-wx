import wx from 'wx-node';
import { Application } from '../application.js';
import { Builder } from '../builder.js';
import { cancelPress } from './gestures.js';
import { View } from './view.js';

const MIN_WIDTH = 240;

/** Functions closing the modal pages, by page. */
const closers = new WeakMap();

Object.assign(View.prototype, {
    /**
     * Shows a page in a window above the current one.
     * @param page name of its module, or a view
     * @param options { context, closeCallback, fullscreen, cancelable, title }
     */
    showModal(page, { context, closeCallback, fullscreen, cancelable = true, title = '' } = {}) {
        const view = 'string' === typeof page ? Builder.createViewFromEntry({ moduleName: page }) : page;
        const owner = Application.activeWindow;
        const style = wx.wxDEFAULT_DIALOG_STYLE | wx.wxRESIZE_BORDER;
        const dialog = new wx.wxDialog(owner, wx.wxID_ANY, title, null, null, style);
        const close = (...results) => {
            if (!closers.delete(view)) return;
            Application.modals = Application.modals.filter((modal) => dialog !== modal.dialog);
            dialog.EndModal(wx.wxID_CANCEL);
            view.detach();
            setImmediate(() => dialog.IsAlive() && dialog.Destroy());
            closeCallback?.(...results);
        };
        closers.set(view, close);
        dialog.Bind(wx.wxEVT_CLOSE_WINDOW, (event) => {
            event.Veto();
            if (cancelable) close();
        });
        dialog.Bind(wx.wxEVT_CHAR_HOOK, (event) => {
            if (wx.WXK_ESCAPE !== event.keyCode) event.Skip();
            else if (cancelable) close();
        });
        dialog.Bind(wx.wxEVT_SIZE, () => view.layoutRoot());

        const args = { context, closeCallback: close };
        view.notify({ eventName: 'showingModally', ...args });
        view.attach(dialog);
        const available = owner.GetClientSize();
        const size = view.measure(available.width, available.height);
        const width = Math.min(available.width, Math.max(size.width, dialog.FromDIP(MIN_WIDTH)));
        const height = Math.min(available.height, view.measure(width, available.height).height);
        dialog.SetClientSize(fullscreen ? available : [Math.ceil(width), Math.ceil(height)]);
        dialog.Centre();
        view.layoutRoot();
        Application.modals = [...Application.modals, { dialog, view }];
        cancelPress();
        dialog.ShowModalAsync();
        view.notify({ eventName: 'shownModally', ...args });
        return view;
    },

    /** Closes the modal page containing the view, giving `results` to its `closeCallback`. */
    closeModal(...results) {
        let root = this;
        while (root.parent) root = root.parent;
        closers.get(root)?.(...results);
    },
});
