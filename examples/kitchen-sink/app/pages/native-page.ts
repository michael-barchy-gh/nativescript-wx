import type { CreateViewEventData } from '@nativescript/core';
import { createNativeView } from '~/native-view';

export function onNavigatingTo() {}

export function onCreatingView(args: CreateViewEventData) {
    args.view = createNativeView(args);
}
