import { Device, NavigatedData, Page, Screen, Utils } from '@nativescript/core';
import { CalculatorModel } from '~/models/calculator-model';

const model = new CalculatorModel();

let currentPage: Page | null = null;

export function onNavigatingTo({ object }: NavigatedData) {
    const page = object as Page;
    page.bindingContext = model;
    if ('Desktop' === Device.os) {
        page.actionBarHidden = true;
        return;
    }
    currentPage = page;
    page.on('loaded', () => {
        const screen = Screen.mainScreen;
        const availableWidth = screen.widthDIPs - 80;
            const availableHeight = screen.heightDIPs - 290;
        const size = Math.floor(Math.min(availableWidth / 4, availableHeight / 5));
        const grid = page.getViewById('buttons') as any;
        if (grid) {
            const count = grid.getChildrenCount ? grid.getChildrenCount() : 0;
            for (let i = 0; i < count; i++) {
                const child = grid.getChildAt(i);
                child.width = size;
                child.height = size;
                child.borderRadius = size / 2;
            }
        }
    });
}

export function onTap(args: any) {
    const view = args.object;
    view.opacity = 0.6;
    Utils.setTimeout(() => { view.opacity = 1; }, 80);
    model.press(view.text);
}

export function onCopy() {
    model.notifyCopied();
    Utils.copyToClipboard(model.display);
}