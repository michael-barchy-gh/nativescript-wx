import wx from 'wx-node';
import { defineItems, Items } from './items.js';
import { ContentView, StackLayout } from './layouts.js';
import { defineProperties } from './property.js';
import { Label } from './text.js';
import { View } from './view.js';

/** The template of the lists without `itemTemplate`: the item itself, as a text. */
const createDefaultRow = () => Object.assign(new Label(), { margin: 12 });

function bindItem(row, item) {
    row.bindingContext = item;
    if (row instanceof Label && 0 === row.bindings.length) row.text = item;
}

/** A wxRecycledList: the rows, all of the same height, are reused while scrolling. */
export class ListView extends View {
    static itemTapEvent = 'itemTap';

    itemTemplate = createDefaultRow;
    source = new Items(() => this.refresh());
    #rows = new Map();
    #rowHeight = 0;

    createNative(parent) {
        this.#rowHeight = 0;
        const list = new wx.wxRecycledList(parent, wx.wxID_ANY, null, null, {
            rowHeight: () => this.#getRowHeight(),
            createRow: () => this.#createRow().desktop,
            bindRow: (native, index) => {
                const row = this.#rows.get(native);
                bindItem(row, this.source.get(index));
                View.forgetSizes();
                this.#placeRow(row);
            },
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

    #placeRow(row) {
        const { x, y } = row.desktop.GetPosition();
        row.place(x, y, this.desktop.GetClientSize().width, this.#getRowHeight());
    }

    /** The height given to the list, or else the one of a row showing the first item. */
    #getRowHeight() {
        if (this.rowHeight) return Math.round(this.toPixels(this.rowHeight));
        if (!this.#rowHeight) {
            const row = this.#createRow();
            bindItem(row, this.source.get(0));
            this.#rowHeight = Math.max(1, Math.ceil(row.measure(this.desktop.GetClientSize().width || Infinity).height));
            this.children = this.children.filter((child) => row !== child);
            this.#rows.delete(row.desktop);
            row.detach();
        }
        return this.#rowHeight;
    }

    /** Shows the items again. */
    refresh() {
        this.desktop?.SetRowCount(this.source.length);
    }

    scrollToIndex(index) {
        this.source.flush();
        this.desktop?.ScrollToRow(index);
    }

    onChildTap(view) {
        const index = view === this ? -1 : this.desktop.GetRowIndex(view.desktop);
        if (0 > index || !this.hasListeners(ListView.itemTapEvent)) return false;
        this.notify({ eventName: ListView.itemTapEvent, index, view });
        return true;
    }

    measureContent(width) {
        const { length } = this.source;
        return { width: Infinity === width ? 0 : width, height: length ? length * this.#getRowHeight() : 0 };
    }

    placeContent() {
        for (const row of this.#rows.values()) if (row.desktop.IsShown()) this.#placeRow(row);
    }
}

/** Creates a view for each item, in a StackLayout or in the layout given by `itemsLayout`. */
export class Repeater extends ContentView {
    itemTemplate = createDefaultRow;
    source = new Items(() => this.refresh());

    constructor() {
        super();
        super.addChild(new StackLayout());
    }

    get itemsLayout() {
        return this.content;
    }
    set itemsLayout(layout) {
        this.content = layout;
        this.refresh();
    }

    /** Called for the layout in `<Repeater.itemsLayout>`. */
    addChild(layout) {
        if (0 < this.children.length) this.removeChild(this.content);
        super.addChild(layout);
    }

    attach(parent) {
        this.refresh();
        super.attach(parent);
    }

    refresh() {
        if (!this.content) return;
        for (const child of [...this.content.children]) this.content.removeChild(child);
        for (const item of this.source.toArray()) {
            const view = this.itemTemplate();
            bindItem(view, item);
            this.content.addChild(view);
        }
    }
}

defineItems(ListView);
defineItems(Repeater);
defineProperties(ListView, { rowHeight: { affectsLayout: true } });
