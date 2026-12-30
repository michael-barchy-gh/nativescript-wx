import { fromObject, type NavigatedData, type Page } from '@nativescript/core';

const model = fromObject({ index: 0, title: 'Third', items: ['A list', 'in a', 'tab'] });

export function onNavigatingTo({ object }: NavigatedData) {
    (object as Page).bindingContext = model;
}

export function onLast() {
    model.set('index', 2);
}
