import { Device, Observable, ObservableArray } from '@nativescript/core';

export interface Greeting {
    text: string;
    time: string;
}

export class HomeModel extends Observable {
    readonly platform = Device.os;
    readonly history = new ObservableArray<Greeting>();
    greeting = 'Hello World!';
    name = '';

    onGreet() {
        this.set('greeting', `Hello ${this.name.trim() || 'World'}!`);
        this.history.unshift({ text: this.greeting, time: new Date().toLocaleTimeString() });
    }
}
