import { type Button, type EventData, Frame, fromObject, type NavigatedData, type Page } from '@nativescript/core';

const model = fromObject({
    transitions: ['none', 'slide', 'slideRight', 'slideTop', 'slideBottom', 'fade'],
    message: 'Hello',
    events: '',
});

function log({ eventName, isBackNavigation }: NavigatedData) {
    const lines = [`${eventName}${isBackNavigation ? ' (back)' : ''}`, ...model.get('events').split('\n')];
    model.set('events', lines.slice(0, 6).join('\n'));
}

const open = (transition?: string) =>
    Frame.topmost().navigate({
        moduleName: 'pages/detail-page',
        context: { message: model.get('message'), transition: transition ?? 'none' },
        ...(transition && 'none' !== transition ? { transition: { name: transition, duration: 400 } } : { animated: false }),
    });

export function onNavigatingTo(args: NavigatedData) {
    const page = args.object as Page;
    page.bindingContext = model;
    if (!args.isBackNavigation) page.on('navigatedTo, navigatingFrom, navigatedFrom', log);
    log(args);
}

export function onTransition({ object }: EventData) {
    open((object as Button).text);
}

export function onNext() {
    open();
}
