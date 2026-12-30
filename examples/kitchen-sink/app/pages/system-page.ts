import { Device, type EventData, fromObject, Length, type NavigatedData, type Page, Screen, Trace, Utils, type View } from '@nativescript/core';
import { events } from '~/lifecycle';

const model = fromObject({ device: '', location: 'Tap the label', taps: 0, calls: 0, events });
const countCall = Utils.debounce(() => model.set('calls', model.get('calls') + 1), 400);

export function onNavigatingTo({ object }: NavigatedData) {
    const { widthDIPs, heightDIPs, scale } = Screen.mainScreen;
    const lines = [
        `${Device.os} ${Device.osVersion}, ${Device.deviceType}, ${Device.language}`,
        `${Math.round(widthDIPs)} x ${Math.round(heightDIPs)} DIPs, scale ${scale}`,
        `10 DIPs are ${Length.toDevicePixels(10, 0)} pixels`,
    ];
    model.set('device', lines.join('\n'));
    (object as Page).bindingContext = model;
}

export function onLocate({ object }: EventData) {
    const view = object as View;
    const format = ({ x, y }: { x: number; y: number }) => `${Math.round(x)}, ${Math.round(y)}`;
    const { width, height } = view.getActualSize();
    model.set('location', [
        `In the window: ${format(view.getLocationInWindow())}`,
        `On the screen: ${format(view.getLocationOnScreen())}`,
        `Size: ${Math.round(width)} x ${Math.round(height)}`,
    ].join('\n'));
}

export function onOpenUrl() {
    Utils.openUrl('https://nativescript.org');
}

export function onCopy() {
    Utils.copyToClipboard(model.get('device'));
}

export function onDebounced() {
    model.set('taps', model.get('taps') + 1);
    countCall();
}

export function onTrace() {
    Trace.enable();
    Trace.setCategories(Trace.categories.Debug);
    Trace.write('A message for the developer', Trace.categories.Debug, Trace.messageType.info);
}
