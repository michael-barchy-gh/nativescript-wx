import { type EventData, fromObject, type Observable, type Page, type ShownModallyData, type View } from '@nativescript/core';

let model: Observable;

export function onShownModally({ object, context }: ShownModallyData) {
    model = fromObject({ context: JSON.stringify(context), answer: '' });
    (object as Page).bindingContext = model;
}

export function onClose({ object }: EventData) {
    (object as View).closeModal(model.get('answer'));
}
