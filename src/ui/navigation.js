import { Builder } from '../builder.js';
import { Application } from '../application.js';
import { ContentView, GridLayout } from './layouts.js';
import { defineProperties } from './property.js';
import { Button, Label } from './text.js';
import { playTransition } from './transition.js';
import { View } from './view.js';

const BAR_HEIGHT = 48;

/** A button of the action bar. */
export class ActionItem extends Button {
    attach(parent) {
        super.attach(parent);
        if (!this.backgroundColor) this.desktop.SetBackgroundColour(this.backdrop);
    }
}

/** Goes back, unless it has a `tap` listener. */
export class NavigationButton extends ActionItem {
    raiseTap(point) {
        if (this.hasListeners(View.tapEvent)) super.raiseTap(point);
        else this.page.frame.goBack();
    }
}

/** The navigation button, the title and the action items, from left to right. */
export class ActionBar extends GridLayout {
    attach(parent) {
        const items = this.children.filter((child) => child instanceof ActionItem);
        const back = items.find((item) => item instanceof NavigationButton) ?? this.#createBackButton();
        const others = items.filter((item) => back !== item);
        const title = this.children.find((child) => !(child instanceof ActionItem)) ?? new Label();
        if (undefined === title.values.text && title instanceof Label) {
            Object.assign(title, { text: this.title, fontSize: 18, margin: '0 12', verticalAlignment: 'center' });
        }
        this.titleLabel = title;
        this.children = [...(back ? [back] : []), title, ...others];
        this.children.forEach((child, i) => Object.assign(child, { parent: this, col: i }));
        this.columns = this.children.map((child) => (title === child ? '*' : 'auto')).join(',');
        this.height ??= BAR_HEIGHT;
        super.attach(parent);
    }

    #createBackButton() {
        return this.page?.frame?.canGoBack() ? Object.assign(new NavigationButton(), { text: '← Back' }) : null;
    }
}

export class Page extends ContentView {
    static navigatingToEvent = 'navigatingTo';
    static navigatedToEvent = 'navigatedTo';
    static navigatingFromEvent = 'navigatingFrom';
    static navigatedFromEvent = 'navigatedFrom';

    get page() {
        return this;
    }
    get frame() {
        return this.parent;
    }
    get actionBar() {
        return this.children.find((child) => child instanceof ActionBar);
    }
    get content() {
        return this.children.find((child) => !(child instanceof ActionBar));
    }
    set content(view) {
        if (this.content) this.removeChild(this.content);
        if (view) this.addChild(view);
    }
    get #isBarShown() {
        return Boolean(this.actionBar) && 'true' !== `${this.actionBarHidden}`;
    }

    measureContent(width, height) {
        const barHeight = this.#isBarShown ? this.actionBar.measure(width).height : 0;
        const size = this.content?.measure(width, Math.max(0, height - barHeight)) ?? { width: 0, height: 0 };
        return { width: size.width, height: size.height + barHeight };
    }

    placeContent(x, y, width, height) {
        const { actionBar } = this;
        const isShown = this.#isBarShown;
        const barHeight = isShown ? actionBar.measure(width).height : 0;
        actionBar?.desktop.Show(isShown);
        if (isShown) actionBar.place(x, y, width, barHeight);
        this.content?.place(x, y + barHeight, width, height - barHeight);
    }
}

/** Shows a page at a time. The previous ones are kept, hidden. */
export class Frame extends ContentView {
    static #current = null;

    #entries = [];
    /** The one being played, if any. */
    #transition = null;

    static topmost() {
        return Frame.#current;
    }

    get page() {
        return this.parent?.page;
    }
    get currentEntry() {
        return this.#entries.at(-1);
    }
    get currentPage() {
        return this.currentEntry?.page;
    }
    get backStack() {
        return this.#entries.slice(0, -1);
    }

    attach(parent) {
        Frame.#current = this;
        super.attach(parent);
        if (this.defaultPage && !this.currentPage) this.navigate(this.defaultPage);
        this.#applyWindowOptions();
    }

    canGoBack() {
        return 1 < this.#entries.length;
    }

    /** Shows a page, given the name of its module or { moduleName, create, context, clearHistory, transition, animated }. */
    navigate(entry) {
        const options = 'string' === typeof entry ? { moduleName: entry } : entry;
        const page = Builder.createViewFromEntry(options);
        this.#transition?.finish();
        const previous = this.currentPage;
        this.#notifyPages(previous, page, options.context, false);
        const removed = options.clearHistory ? this.#entries.splice(0) : [];
        this.#entries.push({ ...options, page });
        page.navigationContext = options.context;
        this.addChild(page);
        View.withoutPainting(this.desktop, () =>
            this.#show(previous, page, options, false, () => {
                for (const old of removed) this.removeChild(old.page);
            }),
        );
    }

    goBack() {
        if (!this.canGoBack()) return;
        this.#transition?.finish();
        const { page: previous, transition, animated } = this.currentEntry;
        const { page, context } = this.#entries.at(-2);
        this.#notifyPages(previous, page, context, true);
        this.#entries.pop();
        View.withoutPainting(this.desktop, () =>
            this.#show(previous, page, { context, transition, animated }, true, () => this.removeChild(previous)),
        );
    }

    #notifyPages(previous, page, context, isBackNavigation) {
        previous?.notify({ eventName: Page.navigatingFromEvent, isBackNavigation });
        page.notify({ eventName: Page.navigatingToEvent, context, isBackNavigation });
    }

    /** The page is hidden during its layout: Windows would paint it again for each view which moves. */
    #show(previous, page, { context, animated, transition = this.transition }, isBackNavigation, onEnd) {
        page.desktop.Hide();
        this.layoutRoot();
        page.desktop.Show();
        const end = () => {
            this.#transition = null;
            previous?.desktop?.Hide();
            previous?.notify({ eventName: Page.navigatedFromEvent, isBackNavigation });
            page.notify({ eventName: Page.navigatedToEvent, context, isBackNavigation });
            onEnd();
        };
        const options = 'string' === typeof transition ? { name: transition } : transition;
        if (previous && options && false !== animated) {
            this.#transition = playTransition(this, previous, page, options, isBackNavigation, end);
        }
        if (!this.#transition) end();
    }

    placeContent(x, y, width, height) {
        this.currentPage?.place(x, y, width, height);
        this.#transition?.update();
    }

    /** Applies window title/size/transparency from CSS custom properties (`--window-*` on Frame). */
    #applyWindowOptions() {
        const { styles } = this;
        const title = styles['--window-title'];
        const width = styles['--window-width'];
        const height = styles['--window-height'];
        const transparency = styles['--window-transparency'];
        const window = Application.desktop;
        if (!window || !(title || width || height || undefined !== transparency)) return;
        if (title) window.SetTitle(title);
        if (width || height) {
            const { width: cw, height: ch } = window.GetClientSize();
            window.SetClientSize([
                width ? window.FromDIP(parseFloat(width)) : cw,
                height ? window.FromDIP(parseFloat(height)) : ch,
            ]);
        }
        if (undefined !== transparency) {
            const alpha = Math.round(Math.min(1, Math.max(0, parseFloat(transparency))) * 255);
            window.SetTransparent(alpha);
        }
    }
}

defineProperties(ActionItem, {
    margin: { default: '6 8', affectsLayout: true },
    verticalAlignment: { default: 'center', affectsLayout: true },
});
defineProperties(ActionBar, { title: { apply: (view, title) => view.titleLabel && (view.titleLabel.text = title) } });
defineProperties(Page, { actionBarHidden: { default: false, affectsLayout: true } });
