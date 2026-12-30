import { Builder, getRootLayout, type ShadeCoverOptions } from '@nativescript/core';

async function open(shadeCover?: ShadeCoverOptions) {
    const view = Builder.createViewFromEntry({ moduleName: 'components/popup' });
    try {
        await getRootLayout().open(view, { shadeCover });
    } catch (error) {
        console.error(error);
    }
}

export function onNavigatingTo() {}

export function onOpenShaded() {
    open({ color: '#000000', opacity: 0.5, tapToClose: true });
}

export function onOpen() {
    open();
}

export function onCloseAll() {
    getRootLayout().closeAll();
}
