const isPlainObject = (value) => Boolean(value) && 'object' === typeof value && !Array.isArray(value) && !(value instanceof Observable);

export class Observable {
    static propertyChangeEvent = 'propertyChange';

    #listeners = new Map();

    /** @param isRecursive also makes Observables of the objects inside, except arrays */
    static fromObject(source, isRecursive = false) {
        const observable = new Observable();
        for (const [name, value] of Object.entries(source)) {
            let current = isRecursive && isPlainObject(value) ? Observable.fromObject(value, true) : value;
            Object.defineProperty(observable, name, {
                enumerable: true,
                get: () => current,
                set: (next) => {
                    const oldValue = current;
                    current = next;
                    if (oldValue !== next) observable.notifyPropertyChange(name, next, oldValue);
                },
            });
        }
        /** The properties above already notify their changes. */
        const set = (name, value) => {
            if (Object.hasOwn(source, name)) observable[name] = value;
            else Observable.prototype.set.call(observable, name, value);
        };
        return Object.defineProperty(observable, 'set', { value: set });
    }

    /** Adds a listener for one or more events, separated by commas. */
    on(names, callback, thisArg) {
        for (const name of names.split(',').map((text) => text.trim())) {
            if (!this.#listeners.has(name)) this.#listeners.set(name, []);
            this.#listeners.get(name).push({ callback, thisArg });
        }
    }

    once(names, callback, thisArg) {
        const listener = (data) => {
            this.off(names, listener);
            callback.call(thisArg, data);
        };
        this.on(names, listener);
    }

    /** Removes a listener, or all those of the events. */
    off(names, callback, thisArg) {
        for (const name of names.split(',').map((text) => text.trim())) {
            const isKept = (item) => callback && (callback !== item.callback || (thisArg && thisArg !== item.thisArg));
            this.#listeners.set(name, (this.#listeners.get(name) ?? []).filter(isKept));
        }
    }

    addEventListener(...args) {
        this.on(...args);
    }
    removeEventListener(...args) {
        this.off(...args);
    }

    hasListeners(name) {
        return 0 < (this.#listeners.get(name)?.length ?? 0);
    }

    notify(data) {
        data.object ??= this;
        for (const { callback, thisArg } of this.#listeners.get(data.eventName) ?? []) callback.call(thisArg ?? this, data);
    }

    notifyPropertyChange(propertyName, value, oldValue) {
        const eventName = Observable.propertyChangeEvent;
        this.notify({ eventName, propertyName, value, oldValue });
        this.notify({ eventName: `${propertyName}Change`, propertyName, value, oldValue });
    }

    get(name) {
        return this[name];
    }

    set(name, value) {
        const oldValue = this[name];
        if (oldValue === value) return;
        this[name] = value;
        this.notifyPropertyChange(name, value, oldValue);
    }
}

export const fromObject = (source) => Observable.fromObject(source);
export const fromObjectRecursive = (source) => Observable.fromObject(source, true);

const READ_METHODS = ['concat', 'every', 'filter', 'find', 'findIndex', 'forEach', 'includes', 'indexOf', 'join', 'map', 'reduce', 'slice', 'some'];

/** An array notifying its changes with the event `change`. */
export class ObservableArray extends Observable {
    static changeEvent = 'change';

    #items;

    static {
        for (const name of READ_METHODS) {
            this.prototype[name] = function (...args) {
                return this.#items[name](...args);
            };
        }
    }

    constructor(items = []) {
        super();
        this.#items = 'number' === typeof items ? new Array(items) : [...items];
    }

    get length() {
        return this.#items.length;
    }
    set length(value) {
        this.splice(value);
    }
    [Symbol.iterator]() {
        return this.#items[Symbol.iterator]();
    }
    getItem(index) {
        return this.#items[index];
    }
    setItem(index, value) {
        const removed = [this.#items[index]];
        this.#items[index] = value;
        this.#notifyChange('update', index, removed, 1);
    }
    push(...items) {
        this.splice(this.length, 0, ...items.flat());
        return this.length;
    }
    pop() {
        return this.splice(Math.max(0, this.length - 1), 1)[0];
    }
    shift() {
        return this.splice(0, 1)[0];
    }
    unshift(...items) {
        this.splice(0, 0, ...items);
        return this.length;
    }
    splice(start, deleteCount = this.length, ...items) {
        const removed = this.#items.splice(start, deleteCount, ...items);
        this.#notifyChange('splice', start, removed, items.length);
        return removed;
    }
    sort(compare) {
        this.#items.sort(compare);
        this.#notifyChange('update', 0, [], this.length);
        return this;
    }
    reverse() {
        this.#items.reverse();
        this.#notifyChange('update', 0, [], this.length);
        return this;
    }

    #notifyChange(action, index, removed, addedCount) {
        this.notify({ eventName: ObservableArray.changeEvent, action, index, removed, addedCount });
        if (removed.length !== addedCount) this.notifyPropertyChange('length', this.length);
    }
}
