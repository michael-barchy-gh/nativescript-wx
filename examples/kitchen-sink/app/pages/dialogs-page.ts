import { Dialogs, type EventData, fromObject, type NavigatedData, type Page, type View } from '@nativescript/core';

const model = fromObject({ result: 'None' });

const show = (value: unknown) => void model.set('result', JSON.stringify(value) ?? 'undefined');

export function onNavigatingTo({ object }: NavigatedData) {
    (object as Page).bindingContext = model;
}

export async function onAlert() {
    await Dialogs.alert({ title: 'alert', message: 'Something to know', okButtonText: 'Fine' });
    show('closed');
}

export async function onConfirm() {
    show(await Dialogs.confirm({ title: 'confirm', message: 'Are you sure?', okButtonText: 'Yes', cancelButtonText: 'No', neutralButtonText: 'Later' }));
}

export async function onPrompt() {
    show(await Dialogs.prompt({ title: 'prompt', message: 'Your name?', defaultText: 'Ada', okButtonText: 'OK', cancelButtonText: 'Cancel' }));
}

export async function onLogin() {
    const { result, userName } = await Dialogs.login({ title: 'login', message: 'Who are you?', userNameHint: 'Name', passwordHint: 'Password', okButtonText: 'OK', cancelButtonText: 'Cancel' });
    show({ result, userName });
}

export async function onAction() {
    show(await Dialogs.action({ title: 'action', message: 'Pick a color', actions: ['Red', 'Green', 'Blue'], cancelButtonText: 'Cancel' }));
}

function openModal(object: View, fullscreen: boolean) {
    object.showModal('pages/modal-page', { context: { fullscreen }, closeCallback: show, fullscreen, cancelable: true });
}

export function onModal({ object }: EventData) {
    openModal(object as View, false);
}

export function onFullscreen({ object }: EventData) {
    openModal(object as View, true);
}
