import { Application, type EventData, fromObject, type NavigatedData, type Page, type View } from '@nativescript/core';

const model = fromObject({ isOn: true, theme: '' });
let isLoading = false;

export function onNavigatingTo({ object }: NavigatedData) {
    (object as Page).bindingContext = model;
    model.set('theme', Application.systemAppearance());
}

export function onToggle({ object }: EventData) {
    const label = (object as View).page.getViewById<View>('loading');
    isLoading = !isLoading;
    if (isLoading) label.addPseudoClass('loading');
    else label.deletePseudoClass('loading');
}

export function onAddCss({ object }: EventData) {
    (object as View).page.getViewById<View>('dynamic').addCss('.dynamic { background-color: #10b981; color: white; font-weight: bold; }');
}

/** The app usually follows the system: this method is not public. */
export function onTheme() {
    (Application as any).setSystemAppearance('dark' === Application.systemAppearance() ? 'light' : 'dark');
    model.set('theme', Application.systemAppearance());
}
