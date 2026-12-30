import wx from 'wx-node';
import { evaluate } from '../binding.js';
import { bindItem, createDefaultRow, defineItems, Items } from './items.js';
import { ContentView } from './layouts.js';
import { defineProperties } from './property.js';
import { View } from './view.js';

const ESTIMATED_ROW_HEIGHT = 44;
const MARGINS = ['margin', 'marginTop', 'marginRight', 'marginBottom', 'marginLeft'];

/** A wxRecycledList: the rows are reused while scrolling. Each one is as high as its content, or `rowHeight`. */
export class ListView extends View {
    static itemTapEvent = 'itemTap';
    static itemLoadingEvent = 'itemLoading';
    static loadMoreItemsEvent = 'loadMoreItems';

    itemTemplate = createDefaultRow;
    /** [{ key, createView }]: `itemTemplateSelector` gives the key for an item. */
    itemTemplates = [];
    itemTemplateSelector = null;
    source = new Items(() => this.refresh());
    #rows = new Map();
    #loadedCount = 0;
    #isBinding = false;

    createNative(parent) {
        const list = new wx.wxRecycledList(parent, wx.wxID_ANY, null, null, {
            rowHeight: this.rowHeight ? () => Math.round(this.toPixels(this.rowHeight)) : null,
            estimatedRowHeight: parent.FromDIP(ESTIMATED_ROW_HEIGHT),
            rowType: (index) => this.#getTemplateKey(index),
            createRow: (window, key) => this.#createRow(key).desktop,
            bindRow: (native, index) => this.#bindRow(this.#rows.get(native), index),
            onVisibleRows: (first, last) => this.#onVisibleRows(last),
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

    /** The selector is a function, or an expression such as `isHeader ? 'header' : 'row'`. */
    #getTemplateKey(index) {
        const selector = this.itemTemplateSelector;
        const item = this.source.get(index);
        if (!selector) return undefined;
        return 'function' === typeof selector ? selector(item, index, this.items) : evaluate(selector, item);
    }

    /** The list gives their place to the rows: one with margins needs a panel around it. */
    #createRow(key) {
        const template = this.itemTemplates.find((item) => key === item.key);
        const content = template ? template.createView() : this.itemTemplate();
        content.parent = this;
        content.updateStyles();
        let row = content;
        if (MARGINS.some((name) => content[name])) {
            row = new ContentView();
            row.parent = this;
            row.addChild(content);
        }
        this.children.push(row);
        row.attach(this.desktop);
        this.#rows.set(row.desktop, { row, content });
        return row;
    }

    #bindRow({ row, content }, index) {
        this.#isBinding = true;
        try {
            bindItem(content, this.source.get(index));
            this.notify({ eventName: ListView.itemLoadingEvent, index, view: content });
        } finally {
            this.#isBinding = false;
        }
        View.forgetSizes();
        this.#measureRow(row);
        row.fill();
    }

    /** A row is laid out as soon as it is bound: the rest of the window does not change. */
    requestLayout() {
        if (!this.#isBinding) super.requestLayout();
    }

    /** Tells the list the height of a row. Returns true if it has changed. */
    #measureRow(row) {
        if (this.rowHeight) return false;
        const height = Math.max(1, Math.ceil(row.measure(this.desktop.GetClientSize().width).height));
        if (height === row.listHeight) return false;
        row.listHeight = height;
        row.desktop.SetMinSize([-1, height]);
        return true;
    }

    /** Asks once for more items each time the end is reached. */
    #onVisibleRows(last) {
        const { length } = this.source;
        if (last < length - 1 || length === this.#loadedCount) return;
        this.#loadedCount = length;
        setImmediate(() => this.notify({ eventName: ListView.loadMoreItemsEvent }));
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
        const rowHeight = this.toPixels(this.rowHeight || ESTIMATED_ROW_HEIGHT);
        return { width: Infinity === width ? 0 : width, height: this.source.length * rowHeight };
    }

    /** The height of a row can have changed with its bindings. */
    placeContent() {
        for (const [native, { row }] of [...this.#rows]) {
            const index = this.desktop.GetRowIndex(native);
            if (0 > index) continue;
            if (this.#measureRow(row)) this.desktop.RefreshRows(index, index);
            else row.fill();
        }
    }
}

defineItems(ListView);
defineProperties(ListView, { rowHeight: { affectsLayout: true } });
