import {
    fromObject,
    type GestureEventData,
    GestureStateTypes,
    type NavigatedData,
    ObservableArray,
    type Page,
    type PanGestureEventData,
    SwipeDirection,
    type SwipeGestureEventData,
    type TouchGestureEventData,
    type View,
} from '@nativescript/core';

const events = new ObservableArray<string>();
const model = fromObject({ events, touch: 'touch' });
let target: View;
let start = { x: 0, y: 0 };

export function onNavigatingTo({ object }: NavigatedData) {
    const page = object as Page;
    page.bindingContext = model;
    target = page.getViewById('target');
}

export function onGesture({ eventName }: GestureEventData) {
    events.unshift(eventName);
}

export function onSwipe({ direction }: SwipeGestureEventData) {
    events.unshift(`swipe ${SwipeDirection[direction]}`);
}

export function onTouch(args: TouchGestureEventData) {
    model.set('touch', `touch ${args.action} ${Math.round(args.getX())}, ${Math.round(args.getY())}`);
}

export function onPan({ state, deltaX, deltaY }: PanGestureEventData) {
    if (GestureStateTypes.began === state) start = { x: target.translateX as number, y: target.translateY as number };
    target.translateX = start.x + deltaX;
    target.translateY = start.y + deltaY;
    if (GestureStateTypes.changed !== state) events.unshift(`pan ${GestureStateTypes[state]}`);
}
