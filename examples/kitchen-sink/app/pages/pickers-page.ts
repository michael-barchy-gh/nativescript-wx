import { fromObject, type NavigatedData, type Page } from '@nativescript/core';

const model = fromObject({
    date: new Date(),
    hour: 14,
    minute: 30,
    index: 1,
    cities: [
        { id: 'BRU', name: 'Brussels', country: 'Belgium' },
        { id: 'LIS', name: 'Lisbon', country: 'Portugal' },
        { id: 'OSL', name: 'Oslo', country: 'Norway' },
        { id: 'ROM', name: 'Rome', country: 'Italy' },
    ],
});

export function onNavigatingTo({ object }: NavigatedData) {
    (object as Page).bindingContext = model;
}
