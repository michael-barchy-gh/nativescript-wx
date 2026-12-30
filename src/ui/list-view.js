import wx from 'wx-node';
import { ObservableArray } from '../observable.js';
import { defineProperties } from './property.js';
import { Label } from './text.js';
import { View } from './view.js';

/** A wxRecycledList: the rows, all of the same height, are reused while scrolling. */
export class ListView extends View {
    static itemTapEvent = 'itemTap';

    itemTemplate = () => {
        const label = new Label();
        Object.assign(label, { margin: 12, bindingContext: null });
        return label;
    };
    #rows = new Map();
    #rowHeight = 0;
    #source = null;
    #refresh = null;

    /** Refreshes the list once for all the changes made at the same time. */
    #onChange = () => {
        this.#refresh ??= setImmediate(() => this.refresh());
    };

    createNative(parent) {
        this.#rowHeight = 0;
        const list = new wx.wxRecycledList(parent, wx.wxID_ANY, null, null, {
            rowHeight: () => this.#getRowHeight(),
            createRow: () => this.#createRow().desktop,
            bindRow: (native, index) => this.#bindRow(this.#rows.get(native), index),
        });
        list.SetBackgroundColour(this.backdrop);
        return list;
    }

    attach(parent) {
        this.children = [];
        this.#rows.clear();
        super.attach(parent);
        this.refresh();
    }

    #createRow() {
        const row = this.itemTemplate();
        row.parent = this;
        this.children.push(row);
        row.attach(this.desktop);
        this.#rows.set(row.desktop, row);
        return row;
    }

    #getItem(index) {
        return this.items.getItem?.(index) ?? this.items[index];
    }

    #bindRow(row, index) {
        row.bindingContext = this.#getItem(index);
        if (row instanceof Label && 0 === row.bindings.length) row.text = this.#getItem(index);
        View.forgetSizes();
        this.#placeRow(row);
    }

    #placeRow(row) {
        const { x, y } = row.desktop.GetPosition();
        row.place(x, y, this.desktop.GetClientSize().width, this.#getRowHeight());
    }

    /** The height given to the list, or else the one of a row showing the first item. */
    #getRowHeight() {
        if (this.rowHeight) return Math.round(this.toPixels(this.rowHeight));
        if (!this.#rowHeight) {
            const row = this.#createRow();
            row.bindingContext = this.#getItem(0);
            if (row instanceof Label && 0 === row.bindings.length) row.text = this.#getItem(0);
            this.#rowHeight = Math.max(1, Math.ceil(row.measure(this.desktop.GetClientSize().width || Infinity).height));
            this.children = this.children.filter((child) => row !== child);
            this.#rows.delete(row.desktop);
            row.detach();
        }
        return this.#rowHeight;
    }

    listenTo(items) {
        this.#source?.off(ObservableArray.changeEvent, this.#onChange);
        this.#source = items instanceof ObservableArray ? items : null;
        this.#source?.on(ObservableArray.changeEvent, this.#onChange);
        this.refresh();
    }

    /** Shows the items again. */
    refresh() {
        clearImmediate(this.#refresh);
        this.#refresh = null;
        this.desktop?.SetRowCount(this.items?.length ?? 0);
    }

    scrollToIndex(index) {
        if (this.#refresh) this.refresh();
        this.desktop?.ScrollToRow(index);
    }

    onChildTap(view) {
        const index = view === this ? -1 : this.desktop.GetRowIndex(view.desktop);
        if (0 > index || !this.hasListeners(ListView.itemTapEvent)) return false;
        this.notify({ eventName: ListView.itemTapEvent, index, view });
        return true;
    }

    measureContent(width) {
        const count = this.items?.length ?? 0;
        return { width: Infinity === width ? 0 : width, height: count ? count * this.#getRowHeight() : 0 };
    }

    placeContent() {
        for (const row of this.#rows.values()) if (row.desktop.IsShown()) this.#placeRow(row);
    }
}

defineProperties(ListView, {
    items: { affectsLayout: true, apply: (view, items) => view.listenTo(items) },
    rowHeight: { affectsLayout: true },
});
