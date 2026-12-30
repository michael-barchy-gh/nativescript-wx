import { ObservableArray } from '../observable.js';
import { Label } from './text.js';

/** The items shown by a view: an array, an ObservableArray, or an object with `length` and `getItem()`. */
export class Items {
    #source = [];
    #refresh;
    #pending = null;

    /** Refreshes the view once for all the changes made at the same time. */
    #onChange = () => {
        this.#pending ??= setImmediate(() => this.flush());
    };

    /** @param refresh called after a change */
    constructor(refresh) {
        this.#refresh = refresh;
    }

    get length() {
        return this.#source.length;
    }
    get(index) {
        return this.#source.getItem ? this.#source.getItem(index) : this.#source[index];
    }
    toArray() {
        return Array.from({ length: this.length }, (_, i) => this.get(i));
    }

    setSource(source) {
        if (this.#source instanceof ObservableArray) this.#source.off(ObservableArray.changeEvent, this.#onChange);
        this.#source = source ?? [];
        if (this.#source instanceof ObservableArray) this.#source.on(ObservableArray.changeEvent, this.#onChange);
        this.#refresh();
    }

    /** Refreshes the view now if a change is waiting. */
    flush() {
        if (!this.#pending) return;
        clearImmediate(this.#pending);
        this.#pending = null;
        this.#refresh();
    }
}

/** The template of the lists without `itemTemplate`: the item itself, as a text. */
export const createDefaultRow = () => Object.assign(new Label(), { margin: 12, isDefaultRow: true });

/** Shows an item in a view made by a template. */
export function bindItem(row, item) {
    row.bindingContext = item;
    if (row.isDefaultRow) row.text = item;
}

/** Adds the property `items` to a class of views having `source`, an Items. */
export function defineItems(Class) {
    Object.defineProperty(Class.prototype, 'items', {
        get() {
            return this.values.items;
        },
        set(items) {
            this.values.items = items;
            this.source.setSource(items);
            this.requestLayout();
        },
    });
}
