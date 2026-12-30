import { fromObject, Label, type NavigatedData, type Page, type ScrollEventData, type ScrollView, type StackLayout, type View } from '@nativescript/core';

const model = fromObject({ position: 'Scroll the text below' });

const getScroll = (args: any) => (args.object as View).page.getViewById<ScrollView>('vertical');

function fill(layout: StackLayout, count: number, className: string, text: string) {
    for (let i = 1; i <= count; i++) {
        const label = new Label();
        label.className = className;
        label.text = `${text} ${i}`;
        layout.addChild(label);
    }
}

export function onNavigatingTo({ object, isBackNavigation }: NavigatedData) {
    const page = object as Page;
    page.bindingContext = model;
    if (isBackNavigation) return;
    fill(page.getViewById('numbers'), 20, 'box', 'Item');
    fill(page.getViewById('lines'), 60, 'line', 'Line');
}

export function onScroll({ scrollY }: ScrollEventData) {
    model.set('position', `verticalOffset ${Math.round(scrollY)}`);
}

export function onTop(args: any) {
    getScroll(args).scrollToVerticalOffset(0, true);
}

export function onMiddle(args: any) {
    const scroll = getScroll(args);
    scroll.scrollToVerticalOffset(scroll.scrollableHeight / 2, true);
}

export function onBottom(args: any) {
    const scroll = getScroll(args);
    scroll.scrollToVerticalOffset(scroll.scrollableHeight, true);
}
