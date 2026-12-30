import { type NavigatedData, Observable, type Page } from '@nativescript/core';

class ControlsModel extends Observable {
    taps = 0;
    isOn = true;
    level = 40;
    segment = 1;

    onTap() {
        this.set('taps', this.taps + 1);
    }
}

export function onNavigatingTo({ object }: NavigatedData) {
    (object as Page).bindingContext = new ControlsModel();
}
