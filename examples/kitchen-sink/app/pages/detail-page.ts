import { Frame, fromObject, type NavigatedData, type Observable, type Page, Utils } from '@nativescript/core';

let model: Observable;

export function onNavigatingTo({ object, context }: NavigatedData) {
    model = fromObject({ ...context, likes: 0 });
    (object as Page).bindingContext = model;
}

export function onLike() {
    model.set('likes', model.get('likes') + 1);
}

export function onShare() {
    Utils.copyToClipboard(model.get('message'));
}

export function onBack() {
    Frame.topmost().goBack();
}

export function onHome() {
    Frame.topmost().navigate({ moduleName: 'pages/home-page', clearHistory: true });
}
