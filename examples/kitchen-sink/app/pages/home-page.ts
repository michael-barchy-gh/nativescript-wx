import { fromObject, type ItemEventData, type NavigatedData, type Page, type View } from '@nativescript/core';
import { type Demo, findDemos } from '~/demos';

const model = fromObject({ query: '', demos: findDemos('') });
model.on('propertyChange', ({ propertyName, value }: any) => {
    if ('query' === propertyName) model.set('demos', findDemos(value));
});

export function onNavigatingTo({ object }: NavigatedData) {
    (object as Page).bindingContext = model;
}

export function onItemTap({ object, index }: ItemEventData) {
    const { page: name, isHeader }: Demo = model.get('demos')[index];
    if (!isHeader) (object as View).page.frame.navigate(`pages/${name}-page`);
}
