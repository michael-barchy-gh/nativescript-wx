import wx from 'wx-node';
import { hasImageBehind, paintBox } from './box.js';
import { defineProperties, toBoolean } from './property.js';
import { View } from './view.js';

const sum = (values) => values.reduce((total, value) => total + value, 0);

/** A wxPanel, painting the background and the borders. */
export class Container extends View {
    capturesMouse = true;
    /** Whether `paintBox()` paints the view. */
    paintsBox = true;

    createNative(parent) {
        const panel = new wx.wxPanel(parent, wx.wxID_ANY);
        panel.SetBackgroundStyle(wx.wxBG_STYLE_PAINT);
        panel.Bind(wx.wxEVT_PAINT, () => paintBox(this, new wx.wxAutoBufferedPaintDC(panel)));
        panel.SetBackgroundColour(this.backdrop);
        return panel;
    }

    /** The text read by the tools for blind people. */
    applyAccessibility() {
        this.desktop.SetLabel(this.accessibilityLabel ?? '');
    }

    /** The views without a background have the colour of the one behind them. */
    applyBackground() {
        this.desktop.SetBackgroundColour(this.backdrop);
        this.desktop.Refresh();
        for (const child of this.layoutChildren) if (child.desktop && !child.backgroundColor) child.applyBackground();
    }
}

/** All the children take the whole room. */
export class ContentView extends Container {
    get content() {
        return this.children[0];
    }
    set content(view) {
        for (const child of this.children) this.removeChild(child);
        if (view) this.addChild(view);
    }

    measureContent(width, height) {
        const sizes = this.children.map((child) => child.measure(width, height));
        return { width: Math.max(0, ...sizes.map((size) => size.width)), height: Math.max(0, ...sizes.map((size) => size.height)) };
    }
    placeContent(x, y, width, height) {
        for (const child of this.children) child.place(x, y, width, height);
    }
}

export class StackLayout extends Container {
    measureContent(width, height) {
        const isVertical = 'vertical' === this.orientation;
        const sizes = this.layoutChildren.map((child) => child.measure(isVertical ? width : Infinity, isVertical ? Infinity : height));
        const widths = sizes.map((size) => size.width);
        const heights = sizes.map((size) => size.height);
        return isVertical
            ? { width: Math.max(0, ...widths), height: sum(heights) }
            : { width: sum(widths), height: Math.max(0, ...heights) };
    }
    placeContent(x, y, width, height) {
        for (const child of this.layoutChildren) {
            if ('vertical' === this.orientation) {
                const size = child.measure(width, Infinity);
                child.place(x, y, width, size.height);
                y += size.height;
            } else {
                const size = child.measure(Infinity, height);
                child.place(x, y, size.width, height);
                x += size.width;
            }
        }
    }
}

export class WrapLayout extends Container {
    #flow(width, callback) {
        let x = 0;
        let y = 0;
        let lineHeight = 0;
        let usedWidth = 0;
        for (const child of this.layoutChildren) {
            const cell = { width: this.itemWidth && this.toPixels(this.itemWidth), height: this.itemHeight && this.toPixels(this.itemHeight) };
            const desired = child.measure(cell.width || width, cell.height || undefined);
            const size = { width: cell.width || desired.width, height: cell.height || desired.height };
            if (0 < x && x + size.width > width) {
                x = 0;
                y += lineHeight;
                lineHeight = 0;
            }
            callback?.(child, x, y, size);
            x += size.width;
            usedWidth = Math.max(usedWidth, x);
            lineHeight = Math.max(lineHeight, size.height);
        }
        return { width: usedWidth, height: y + lineHeight };
    }
    measureContent(width) {
        return this.#flow(width);
    }
    placeContent(left, top, width) {
        this.#flow(width, (child, x, y, size) => child.place(left + x, top + y, size.width, size.height));
    }
}

export class AbsoluteLayout extends Container {
    #getBounds(child) {
        return { x: child.toPixels(child.left), y: child.toPixels(child.top), ...child.measure() };
    }
    measureContent() {
        const bounds = this.layoutChildren.map((child) => this.#getBounds(child));
        return {
            width: Math.max(0, ...bounds.map(({ x, width }) => x + width)),
            height: Math.max(0, ...bounds.map(({ y, height }) => y + height)),
        };
    }
    placeContent(left, top) {
        for (const child of this.layoutChildren) {
            const { x, y, width, height } = this.#getBounds(child);
            child.place(left + x, top + y, width, height);
        }
    }
}

/** Each child takes a side of the remaining room, and the last one takes all of it. */
export class DockLayout extends Container {
    measureContent(width, height) {
        let [usedWidth, usedHeight, maxWidth, maxHeight] = [0, 0, 0, 0];
        for (const child of this.layoutChildren) {
            const size = child.measure(Math.max(0, width - usedWidth), Math.max(0, height - usedHeight));
            maxWidth = Math.max(maxWidth, usedWidth + size.width);
            maxHeight = Math.max(maxHeight, usedHeight + size.height);
            if (['left', 'right'].includes(child.dock)) usedWidth += size.width;
            else usedHeight += size.height;
        }
        return { width: maxWidth, height: maxHeight };
    }

    placeContent(x, y, width, height) {
        this.layoutChildren.forEach((child, i) => {
            if (this.stretchLastChild && i === this.layoutChildren.length - 1) {
                child.place(x, y, width, height);
                return;
            }
            const size = child.measure(width, height);
            const isHorizontal = ['left', 'right'].includes(child.dock);
            const used = isHorizontal ? Math.min(size.width, width) : Math.min(size.height, height);
            const left = 'right' === child.dock ? x + width - used : x;
            const top = 'bottom' === child.dock ? y + height - used : y;
            child.place(left, top, isHorizontal ? used : width, isHorizontal ? height : used);
            if (isHorizontal) width -= used;
            else height -= used;
            if ('left' === child.dock) x += used;
            if ('top' === child.dock) y += used;
        });
    }
}

/** Rows and columns can be `auto`, a number of DIPs, or a share of the remaining room such as `*` or `2*`. */
export class GridLayout extends Container {
    #parseTracks(text) {
        return `${text ?? '*'}`.split(/[\s,]+/).map((track) => {
            if ('auto' === track) return { size: 0, isAuto: true };
            if (track.endsWith('*')) return { size: 0, stars: parseFloat(track) || 1 };
            return { size: this.toPixels(parseFloat(track)) };
        });
    }

    /** Computes the size of the tracks in one direction. */
    #resolve(tracks, available, index, span, measure) {
        const isBounded = Infinity !== available;
        const cells = this.layoutChildren.map((child) => {
            const start = Math.min(child[index], tracks.length - 1);
            return { child, covered: tracks.slice(start, start + child[span]) };
        });
        const grow = (isGrowing) => {
            for (const { child, covered } of cells.toSorted((a, b) => a.covered.length - b.covered.length)) {
                const last = covered.findLast(isGrowing);
                if (!last || (isBounded && covered.some(({ stars }) => stars))) continue;
                last.size += Math.max(0, measure(child) - sum(covered.map(({ size }) => size)));
            }
        };
        grow(({ isAuto }) => isAuto);
        if (!isBounded) {
            grow(({ stars }) => stars);
            return;
        }
        const stars = sum(tracks.map((track) => track.stars ?? 0));
        const free = Math.max(0, available - sum(tracks.map(({ size }) => size)));
        for (const track of tracks) if (track.stars) track.size = (free * track.stars) / stars;
    }

    #getTracks(width, height) {
        const columns = this.#parseTracks(this.columns);
        const rows = this.#parseTracks(this.rows);
        const offset = (tracks, index) => sum(tracks.slice(0, index).map(({ size }) => size));
        const extent = (tracks, index, span) => offset(tracks, index + span) - offset(tracks, index);
        this.#resolve(columns, width, 'col', 'colSpan', (child) => child.measure(width).width);
        this.#resolve(rows, height, 'row', 'rowSpan', (child) => child.measure(extent(columns, child.col, child.colSpan)).height);
        return { columns, rows, offset, extent };
    }

    measureContent(width, height) {
        const { columns, rows, offset } = this.#getTracks(width, height);
        const isStar = (track) => track.stars;
        const natural = { width: offset(columns), height: offset(rows) };
        if (rows.some(isStar) && Infinity !== height) {
            const free = this.#getTracks(width, Infinity);
            natural.height = Math.min(height, free.offset(free.rows));
        }
        if (columns.some(isStar) && Infinity !== width) {
            const free = this.#getTracks(Infinity, height);
            natural.width = Math.min(width, free.offset(free.columns));
        }
        return natural;
    }

    placeContent(x, y, width, height) {
        const { columns, rows, offset, extent } = this.#getTracks(width, height);
        for (const child of this.layoutChildren) {
            const { row, col, rowSpan, colSpan } = child;
            child.place(x + offset(columns, col), y + offset(rows, row), extent(columns, col, colSpan), extent(rows, row, rowSpan));
        }
    }
}

/** iOS effects: plain layouts here. */
export class LiquidGlass extends GridLayout {}
export class LiquidGlassContainer extends AbsoluteLayout {}

const SCROLL_STEP = 10;
const SCROLL_EVENTS = ['TOP', 'BOTTOM', 'LINEUP', 'LINEDOWN', 'PAGEUP', 'PAGEDOWN', 'THUMBTRACK', 'THUMBRELEASE'];

export class ScrollView extends ContentView {
    static scrollEvent = 'scroll';
    #start = '0,0';

    createNative(parent) {
        const window = new wx.wxScrolledWindow(parent, wx.wxID_ANY);
        const isVertical = 'vertical' === this.orientation;
        window.SetScrollRate(isVertical ? 0 : SCROLL_STEP, isVertical ? SCROLL_STEP : 0);
        for (const name of SCROLL_EVENTS) {
            window.Bind(wx[`wxEVT_SCROLLWIN_${name}`], (event) => {
                event.Skip();
                setImmediate(() => this.#notifyScroll());
            });
        }
        window.SetBackgroundStyle(wx.wxBG_STYLE_PAINT);
        window.Bind(wx.wxEVT_PAINT, () => paintBox(this, new wx.wxAutoBufferedPaintDC(window)));
        window.SetBackgroundColour(this.backdrop);
        return window;
    }

    #notifyScroll() {
        if (!this.desktop?.IsAlive()) return;
        const { x, y } = this.desktop.GetViewStart();
        if (this.#start === `${x},${y}`) return;
        this.#start = `${x},${y}`;
        if (this.backgroundImage || hasImageBehind(this)) this.desktop.Refresh();
        this.notify({ eventName: ScrollView.scrollEvent, scrollX: this.horizontalOffset, scrollY: this.verticalOffset });
    }

    /** In DIPs, as the values below. */
    get horizontalOffset() {
        return this.desktop ? (SCROLL_STEP * this.desktop.GetViewStart().x) / this.toPixels(1) : 0;
    }
    get verticalOffset() {
        return this.desktop ? (SCROLL_STEP * this.desktop.GetViewStart().y) / this.toPixels(1) : 0;
    }
    get scrollableWidth() {
        return this.#getScrollable('width');
    }
    get scrollableHeight() {
        return this.#getScrollable('height');
    }
    #getScrollable(name) {
        if (!this.desktop) return 0;
        return Math.max(0, this.desktop.GetVirtualSize()[name] - this.desktop.GetClientSize()[name]) / this.toPixels(1);
    }

    /** wxWidgets scrolls by steps of 10 pixels. */
    scrollToHorizontalOffset(offset) {
        this.#scroll(offset, null);
    }
    scrollToVerticalOffset(offset) {
        this.#scroll(null, offset);
    }
    #scroll(...offsets) {
        if (!this.desktop) return;
        this.desktop.Scroll(offsets.map((offset) => (null === offset ? -1 : Math.round(this.toPixels(Math.max(0, offset)) / SCROLL_STEP))));
        this.#notifyScroll();
    }

    /** The bar can appear once the content has its size, and leaves less room. */
    placeContent() {
        const isVertical = 'vertical' === this.orientation;
        for (let i = 0; 2 > i; i++) {
            const { width, height } = this.desktop.GetClientSize();
            const size = isVertical ? this.content?.measure(width) : this.content?.measure(Infinity, height);
            if (!size) return;
            const extent = isVertical ? [width, Math.max(height, size.height)] : [Math.max(width, size.width), height];
            this.desktop.SetVirtualSize(extent.map(Math.round));
            const start = this.desktop.GetViewStart();
            this.content.place(-SCROLL_STEP * start.x, -SCROLL_STEP * start.y, ...extent);
            const room = this.desktop.GetClientSize();
            if (width === room.width && height === room.height) return;
        }
    }
}

defineProperties(DockLayout, { stretchLastChild: { default: true, parse: toBoolean, affectsLayout: true } });
defineProperties(WrapLayout, {
    itemWidth: { default: 0, parse: Number, affectsLayout: true },
    itemHeight: { default: 0, parse: Number, affectsLayout: true },
});
defineProperties(StackLayout, { orientation: { default: 'vertical', affectsLayout: true } });
defineProperties(ScrollView, { orientation: { default: 'vertical', affectsLayout: true } });
defineProperties(GridLayout, { rows: { affectsLayout: true }, columns: { affectsLayout: true } });
