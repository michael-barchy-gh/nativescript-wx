import type { ItemEventData, ListView, NavigatedData, Page } from '@nativescript/core';
import { HomeModel } from '~/models/home-model';

const model = new HomeModel();

export function onNavigatingTo({ object }: NavigatedData) {
    (object as Page).bindingContext = model;
}

export function onItemTap({ object, index }: ItemEventData) {
    const { page } = object as ListView;
    page.frame.navigate({ moduleName: 'pages/greeting-page', context: model.history.getItem(index) });
}
