import { type EventData, getRootLayout, type View } from '@nativescript/core';

export function onClose({ object }: EventData) {
    getRootLayout().close((object as View).parent as View);
}
