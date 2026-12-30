import { ObservableArray } from '@nativescript/core';

/** The events of the app, the last one first. */
export const events = new ObservableArray<string>();

export const log = (name: string) => void events.unshift(`${new Date().toLocaleTimeString()}  ${name}`);
