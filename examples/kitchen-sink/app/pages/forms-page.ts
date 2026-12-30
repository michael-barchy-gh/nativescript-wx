import { fromObject, type NavigatedData, type Page, type TextField, type View } from '@nativescript/core';

const model = fromObject({ name: '', password: '', age: '', code: '', late: '', notes: 'One\nTwo', event: 'None' });

const getName = (args: any) => (args.object as View).page.getViewById<TextField>('name');

export function onNavigatingTo({ object }: NavigatedData) {
    const page = object as Page;
    page.bindingContext = model;
    page.getViewById<TextField>('code').valueFormatter = (text) => text.toUpperCase();
    page.getViewById<TextField>('name').on('focus, blur', ({ eventName }) => model.set('event', `${eventName} of the name`));
}

export function onReturn() {
    model.set('event', `returnPress: ${model.get('name')}`);
}

export function onFocus(args: any) {
    getName(args).focus();
}

export function onSelect(args: any) {
    const field = getName(args);
    field.focus();
    field.setSelection(0, field.text.length);
}
