import { fromObject, fromObjectRecursive, type Label, type NavigatedData, ObservableArray, type Page, type Slider } from '@nativescript/core';

const tags = new ObservableArray(['one', 'two']);
const model = fromObjectRecursive({ user: { name: 'Ada', address: { city: 'London' } }, price: 12.5 });
model.set('tags', tags);
const volume = fromObject({ level: 3 });

export function onNavigatingTo({ object }: NavigatedData) {
    const page = object as Page;
    page.bindingContext = model;
    page.getViewById<Slider>('slider').bind({ sourceProperty: 'level', targetProperty: 'value', twoWay: true }, volume);
    page.getViewById<Label>('bound').bind({ sourceProperty: 'level', targetProperty: 'text', expression: "'Level ' + Math.round(level)" }, volume);
}

export function onReplace() {
    model.set('user', fromObjectRecursive({ name: 'Grace', address: { city: 'New York' } }));
}

export function onAddTag() {
    tags.push(`tag ${tags.length + 1}`);
}
