import { fromObject, type NavigatedData, type Page } from '@nativescript/core';

const model = fromObject({
    taps: 0,
    long: 'The same text, with the same styles, is shown by the native controls of iOS and Android, and by wxWidgets on the desktop.',
    html: '<h3>Some HTML</h3><p>With <b>bold</b>, <i>italic</i> and a list:</p><ul><li>One</li><li>Two</li></ul>',
});

export function onNavigatingTo({ object }: NavigatedData) {
    (object as Page).bindingContext = model;
}

export function onLinkTap() {
    model.set('taps', model.get('taps') + 1);
}
