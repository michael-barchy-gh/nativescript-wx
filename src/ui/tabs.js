import wx from 'wx-node';
import { Container, ContentView } from './layouts.js';
import { defineProperties } from './property.js';
import { View } from './view.js';

const SELECTED_INDEX_CHANGED = 'selectedIndexChanged';

/** Also sends the event that these components have for `selectedIndex`. */
function notifySelection(view, name, newIndex, oldIndex) {
    if ('selectedIndex' === name) view.notify({ eventName: SELECTED_INDEX_CHANGED, oldIndex, newIndex });
}

/** Replaces the children of a view. */
function setChildren(view, children) {
    for (const child of [...view.children]) view.removeChild(child);
    for (const child of children ?? []) view.addChild(child);
}

/** A page of a TabView. */
export class TabViewItem extends ContentView {
    get view() {
        return this.content;
    }
    set view(view) {
        this.content = view;
    }
}

/** A wxNotebook. */
export class TabView extends View {
    static selectedIndexChangedEvent = SELECTED_INDEX_CHANGED;

    #isChanging = false;

    get items() {
        return this.children;
    }
    set items(items) {
        setChildren(this, items);
    }

    createNative(parent) {
        const style = 'bottom' === this.androidTabsPosition ? wx.wxNB_BOTTOM : wx.wxNB_TOP;
        const book = new wx.wxNotebook(parent, wx.wxID_ANY, null, null, style);
        book.Bind(wx.wxEVT_NOTEBOOK_PAGE_CHANGED, (event) => {
            event.Skip();
            if (this.#isChanging || !this.desktop || book !== event.window) return;
            this.setFromNative('selectedIndex', book.GetSelection());
            this.requestLayout();
        });
        return book;
    }

    attach(parent) {
        super.attach(parent);
        for (const item of this.children) this.#addPage(item);
        this.showSelection();
    }

    insertChild(item, index) {
        super.insertChild(item, index);
        if (!this.desktop) return;
        this.#addPage(item);
        this.showSelection();
    }

    removeChild(item) {
        const index = this.children.indexOf(item);
        if (this.desktop) {
            this.#change(() => this.desktop.DeletePage(index));
            item.forgetNative();
        }
        super.removeChild(item);
    }

    #change(callback) {
        this.#isChanging = true;
        callback();
        this.#isChanging = false;
    }

    #addPage(item) {
        this.#change(() => this.desktop.AddPage(item.desktop, `${item.title ?? ''}`));
    }

    showSelection() {
        const { selectedIndex } = this;
        if (0 > selectedIndex || selectedIndex >= this.desktop.GetPageCount()) return;
        this.#change(() => this.desktop.ChangeSelection(selectedIndex));
        this.requestLayout();
    }

    showTitle(item) {
        const index = this.children.indexOf(item);
        if (index < (this.desktop?.GetPageCount() ?? 0)) this.desktop.SetPageText(index, `${item.title ?? ''}`);
    }

    notifyPropertyChange(name, value, oldValue) {
        super.notifyPropertyChange(name, value, oldValue);
        notifySelection(this, name, value, oldValue);
    }

    measureContent(width) {
        const sizes = this.children.map((item) => item.measure(width));
        return {
            width: Math.max(0, ...sizes.map((size) => size.width)),
            height: Math.max(0, ...sizes.map((size) => size.height)) + this.toPixels(32),
        };
    }

    /** The wxNotebook gives their size to the pages. */
    placeContent() {
        const item = this.children[this.selectedIndex];
        if (!item?.desktop) return;
        const { width, height } = item.desktop.GetClientSize();
        item.placeContent(0, 0, width, height);
    }
}

/** A segment: a wxToggleButton. */
export class SegmentedBarItem extends View {
    createNative(parent) {
        return new wx.wxToggleButton(parent, wx.wxID_ANY, '');
    }

    listenToTaps() {
        this.desktop.Bind(wx.wxEVT_TOGGLEBUTTON, () => this.parent.select(this));
    }

    showTitle() {
        this.desktop.SetLabel(`${this.title ?? ''}`.replaceAll('&', '&&'));
    }
}

/** A row of segments of the same width. */
export class SegmentedBar extends Container {
    static selectedIndexChangedEvent = SELECTED_INDEX_CHANGED;

    get items() {
        return this.children;
    }
    set items(items) {
        setChildren(this, items);
    }

    attach(parent) {
        super.attach(parent);
        this.showSelection();
    }

    insertChild(item, index) {
        super.insertChild(item, index);
        if (this.desktop) this.showSelection();
    }

    select(item) {
        this.setFromNative('selectedIndex', this.children.indexOf(item));
        this.showSelection();
    }

    showSelection() {
        this.children.forEach((item, i) => item.desktop?.SetValue(i === this.selectedIndex));
    }

    notifyPropertyChange(name, value, oldValue) {
        super.notifyPropertyChange(name, value, oldValue);
        notifySelection(this, name, value, oldValue);
    }

    measureContent() {
        const sizes = this.children.map((item) => item.measure());
        return {
            width: Math.max(0, ...sizes.map((size) => size.width)) * sizes.length,
            height: Math.max(0, ...sizes.map((size) => size.height)),
        };
    }

    placeContent(x, y, width, height) {
        const itemWidth = width / this.children.length;
        this.children.forEach((item, i) => item.place(x + i * itemWidth, y, itemWidth, height));
    }
}

const selectedIndex = { default: 0, parse: Number, apply: (view) => view.showSelection() };

defineProperties(TabView, { selectedIndex, androidTabsPosition: { default: 'top' } });
defineProperties(TabViewItem, { title: { apply: (item) => item.parent.showTitle(item) } });
defineProperties(SegmentedBar, { selectedIndex });
defineProperties(SegmentedBarItem, { title: { affectsLayout: true, apply: (item) => item.showTitle() } });
