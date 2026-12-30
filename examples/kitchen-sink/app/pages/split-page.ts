import { fromObject, type ItemEventData, type NavigatedData, type Page, type SplitView, type View } from '@nativescript/core';

const model = fromObject({ items: ['Inbox', 'Sent', 'Archive'], selected: 'Inbox' });

const getSplit = (args: any) => (args.object as View).page.getViewById<SplitView>('split');

export function onNavigatingTo({ object }: NavigatedData) {
    (object as Page).bindingContext = model;
}

export function onItemTap({ index }: ItemEventData) {
    model.set('selected', model.get('items')[index]);
}

export function onHide(args: any) {
    getSplit(args).hidePrimary();
}

export function onShow(args: any) {
    getSplit(args).showPrimary();
}
