import { fromObject, type LoadEventData, type NavigatedData, type Page, type View, type WebView } from '@nativescript/core';

const model = fromObject({
    address: 'https://nativescript.org',
    src: '<html><body style="font-family: sans-serif"><h2>A page of the app</h2><p>Its HTML is in <code>src</code>.</p></body></html>',
    state: '',
});

const getWeb = (args: any) => (args.object as View).page.getViewById<WebView>('web');

export function onNavigatingTo({ object }: NavigatedData) {
    (object as Page).bindingContext = model;
}

export function onOpen() {
    model.set('src', model.get('address'));
}

export function onBack(args: any) {
    const web = getWeb(args);
    if (web.canGoBack) web.goBack();
}

export function onForward(args: any) {
    const web = getWeb(args);
    if (web.canGoForward) web.goForward();
}

export function onReload(args: any) {
    getWeb(args).reload();
}

export function onStarted() {
    model.set('state', 'Loading');
}

export function onFinished({ error }: LoadEventData) {
    model.set('state', error ? `Error: ${error}` : 'Loaded');
}
