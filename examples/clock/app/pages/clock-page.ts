import { Device, NavigatedData, Page, Utils } from '@nativescript/core';
import { ClockModel } from '~/models/clock-model';

const model = new ClockModel();

export function onNavigatingTo({ object }: NavigatedData) {
    const page = object as Page;
    page.bindingContext = model;
    if ('Desktop' === Device.os) page.actionBarHidden = true;
    model.start(Utils);
    page.on('unloaded', () => model.stop());
}
