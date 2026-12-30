import { fromObject, type NavigatedData, ObservableArray, type Page } from '@nativescript/core';

const colors = new ObservableArray([
    { name: 'Rose', value: '#f43f5e' },
    { name: 'Amber', value: '#f59e0b' },
    { name: 'Emerald', value: '#10b981' },
    { name: 'Sky', value: '#0ea5e9' },
]);
const model = fromObject({ colors });

export function onNavigatingTo({ object }: NavigatedData) {
    (object as Page).bindingContext = model;
}

export function onAdd() {
    const digits = Math.floor(Math.random() * 0x1000000).toString(16).padStart(6, '0');
    colors.push({ name: `#${digits}`, value: `#${digits}` });
}
