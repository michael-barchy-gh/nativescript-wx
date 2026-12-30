import { Connectivity, fromObject, Http, knownFolders, type NavigatedData, type Page, path } from '@nativescript/core';

const NAMES = ['none', 'wifi', 'mobile', 'ethernet', 'bluetooth', 'vpn'];
const model = fromObject({ connection: '', url: 'https://jsonplaceholder.typicode.com/todos/1', isBusy: false, answer: '' });

const showConnection = (type: number) => void model.set('connection', NAMES[type]);

/** Shows the answer of a request, or its error. */
async function show(send: (url: string) => Promise<unknown>) {
    model.set('isBusy', true);
    try {
        model.set('answer', JSON.stringify(await send(model.get('url')), null, 2));
    } catch (error) {
        model.set('answer', `${error}`);
    }
    model.set('isBusy', false);
}

export function onNavigatingTo({ object, isBackNavigation }: NavigatedData) {
    const page = object as Page;
    page.bindingContext = model;
    showConnection(Connectivity.getConnectionType());
    Connectivity.startMonitoring(showConnection);
    if (!isBackNavigation) page.on('navigatedFrom', () => Connectivity.stopMonitoring());
}

export function onJson() {
    show((url) => Http.getJSON(url));
}

export function onRequest() {
    show(async (url) => {
        const { statusCode, headers } = await Http.request({ url, method: 'GET', timeout: 10000 });
        return { statusCode, type: headers['Content-Type'] };
    });
}

export function onFile() {
    show(async (url) => {
        const file = await Http.getFile(url, path.join(knownFolders.temp().path, 'answer.json'));
        return { path: file.path, size: file.size };
    });
}
