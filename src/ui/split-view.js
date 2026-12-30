import wx from 'wx-node';
import { defineProperties } from './property.js';
import { View } from './view.js';

/** Roles of the children without `splitRole`, in their order, then the order of the columns. */
const DEFAULT_ROLES = ['primary', 'secondary', 'supplementary', 'inspector'];
const COLUMNS = ['primary', 'supplementary', 'secondary', 'inspector'];
const DEFAULT_FRACTION = 0.3;

/**
 * Up to four columns that the user can resize. A wxSplitterWindow has two panes: the second one contains the
 * next wxSplitterWindow, if there are more than two columns.
 */
export class SplitView extends View {
    static #instance = null;

    #splitters = [];
    #columns = [];
    #width = 0;
    /** Width of the last column, and of the wxSplitterWindow containing it. */
    #inspector = null;

    static getInstance() {
        return SplitView.#instance;
    }

    #getRole(view) {
        return view.splitRole ?? DEFAULT_ROLES[this.children.indexOf(view)];
    }

    createNative(parent) {
        SplitView.#instance = this;
        this.#width = 0;
        this.#splitters = [];
        const order = (view) => COLUMNS.indexOf(this.#getRole(view));
        this.#columns = this.children.toSorted((a, b) => order(a) - order(b));
        for (let i = 0; i < Math.max(1, this.#columns.length - 1); i++) {
            const style = wx.wxSP_LIVE_UPDATE;
            const splitter = new wx.wxSplitterWindow(this.#splitters.at(-1) ?? parent, wx.wxID_ANY, null, null, style);
            splitter.SetMinimumPaneSize(splitter.FromDIP(80));
            splitter.Bind(wx.wxEVT_SPLITTER_SASH_POS_CHANGED, (event) => {
                event.Skip();
                this.requestLayout();
            });
            this.#splitters.push(splitter);
        }
        return this.#splitters[0];
    }

    attach(parent) {
        super.attach(parent);
        this.#columns.forEach((_, i) => this.#show(i));
        if ('secondaryOnly' === this.displayMode) {
            this.hidePrimary();
            this.hideSupplementary();
        }
    }

    /** The wxSplitterWindow of the column. */
    getNativeParent(view) {
        return this.#splitters[Math.min(this.#columns.indexOf(view), this.#splitters.length - 1)];
    }

    /** The two panes of the splitter containing a column. */
    #getPanes(index) {
        return [this.#columns[index].desktop, this.#splitters[index + 1] ?? this.#columns[index + 1].desktop];
    }

    #show(column) {
        const index = Math.min(column, this.#columns.length - 2);
        if (0 > index || this.#splitters[index].IsSplit()) return;
        this.#splitters[index].SplitVertically(...this.#getPanes(index));
        this.#width = 0;
        this.requestLayout();
    }

    #hide(column) {
        const index = Math.min(column, this.#columns.length - 2);
        if (0 > index || !this.#splitters[index].IsSplit()) return;
        this.#splitters[index].Unsplit(this.#getPanes(index)[column - index]);
        this.requestLayout();
    }

    #change(role, change) {
        const column = this.#columns.findIndex((view) => role === this.#getRole(view));
        if (0 <= column && this.desktop) change(column);
    }

    showPrimary() {
        this.#change('primary', (column) => this.#show(column));
    }
    hidePrimary() {
        this.#change('primary', (column) => this.#hide(column));
    }
    showSecondary() {
        this.#change('secondary', (column) => this.#show(column));
    }
    hideSecondary() {
        this.#change('secondary', (column) => this.#hide(column));
    }
    showSupplementary() {
        this.#change('supplementary', (column) => this.#show(column));
    }
    hideSupplementary() {
        this.#change('supplementary', (column) => this.#hide(column));
    }
    showInspector() {
        this.#change('inspector', (column) => this.#show(column));
    }
    hideInspector() {
        this.#change('inspector', (column) => this.#hide(column));
    }

    /** Width of a column, as a share of the whole width. */
    #getFraction(view) {
        const fractions = {
            primary: this.preferredPrimaryColumnWidthFraction,
            supplementary: this.preferredSupplementaryColumnWidthFraction,
            inspector: this.preferredInspectorColumnWidthFraction,
        };
        return fractions[this.#getRole(view)] || DEFAULT_FRACTION;
    }

    measureContent(width, height) {
        const sizes = this.children.map((child) => child.measure(width, height));
        return {
            width: sizes.reduce((total, size) => total + size.width, 0),
            height: Math.max(0, ...sizes.map((size) => size.height)),
        };
    }

    /** Gives the columns their preferred width again. */
    resetWidths() {
        this.#width = 0;
        this.requestLayout();
    }

    /** Sets the columns to their preferred width once. The user can change it afterwards. */
    placeContent(x, y, width) {
        if (!this.#width && 0 < width) {
            this.#width = width;
            this.#inspector = null;
            this.#splitters.forEach((splitter, i) => {
                if (splitter.IsSplit()) splitter.SetSashPosition(Math.round(width * this.#getFraction(this.#columns[i])));
            });
        }
        this.#placeInspector(width);
        for (const child of this.#columns) if (child.desktop.IsShown()) child.fill();
    }

    /** The inspector keeps its width when the window changes, instead of the column before it. */
    #placeInspector(width) {
        const splitter = this.#splitters.at(-1);
        const column = this.#columns.at(-1);
        if (!splitter.IsSplit() || 'inspector' !== this.#getRole(column)) return;
        const available = splitter.GetClientSize().width;
        const isResized = available !== this.#inspector?.available;
        const size = this.#inspector?.size ?? width * this.#getFraction(column);
        if (isResized) splitter.SetSashPosition(Math.round(available - size));
        this.#inspector = { available, size: isResized ? size : available - splitter.GetSashPosition() };
    }
}

const fraction = { default: 0, parse: Number, apply: (view) => view.resetWidths() };

defineProperties(SplitView, {
    displayMode: { default: 'automatic' },
    preferredPrimaryColumnWidthFraction: fraction,
    preferredSupplementaryColumnWidthFraction: fraction,
    preferredInspectorColumnWidthFraction: fraction,
});
