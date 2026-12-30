import type { EventData, NavigatedData, Page, View } from '@nativescript/core';

export function onNavigatingTo({ object, context }: NavigatedData) {
    (object as Page).bindingContext = context;
}

export function onBack({ object }: EventData) {
    (object as View).page.frame.goBack();
}
