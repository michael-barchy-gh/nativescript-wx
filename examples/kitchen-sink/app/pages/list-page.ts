import { alert, type ItemEventData, type ListView, type NavigatedData, Observable, ObservableArray, type Page, type View } from '@nativescript/core';

const PAGE_SIZE = 25;
const MAX_COUNT = 200;

const createItem = (number: number) => ({ title: `Item ${number}`, isBig: 0 === number % 5 });

class ListModel extends Observable {
    #last = 0;
    readonly items = new ObservableArray(this.#createItems());

    #createItems() {
        return Array.from({ length: PAGE_SIZE }, () => createItem(++this.#last));
    }

    onAdd() {
        this.items.unshift(createItem(++this.#last));
    }

    onRemove() {
        this.items.shift();
    }

    onLoadMore() {
        if (MAX_COUNT > this.items.length) this.items.push(...this.#createItems());
    }
}

export function onNavigatingTo({ object }: NavigatedData) {
    (object as Page).bindingContext = new ListModel();
}

export function onItemTap({ object, index }: ItemEventData) {
    const { title } = (object as ListView).page.bindingContext.items.getItem(index);
    alert(title);
}

export function onEnd({ object }: { object: View }) {
    const list = object.page.getViewById<ListView>('list');
    list.scrollToIndex(list.items.length - 1);
}
