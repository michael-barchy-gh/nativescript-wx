import { ApplicationSettings, fromObject, knownFolders, type NavigatedData, type Page } from '@nativescript/core';

const FILE_NAME = 'note.txt';
const documents = knownFolders.documents();
const model = fromObject({
    visits: 0,
    note: '',
    state: '',
    files: [] as string[],
    documents: documents.path,
    temp: knownFolders.temp().path,
    app: knownFolders.currentApp().path,
});

async function showFiles() {
    const entities = await documents.getEntities();
    model.set('files', entities.map(({ name }) => name));
}

export function onNavigatingTo({ object }: NavigatedData) {
    const visits = ApplicationSettings.getNumber('visits', 0) + 1;
    ApplicationSettings.setNumber('visits', visits);
    model.set('visits', visits);
    (object as Page).bindingContext = model;
    showFiles();
}

export function onForget() {
    ApplicationSettings.remove('visits');
    model.set('visits', 0);
}

export async function onSave() {
    await documents.getFile(FILE_NAME).writeText(model.get('note'));
    model.set('state', `Saved in ${FILE_NAME}`);
    showFiles();
}

export async function onRead() {
    if (!documents.contains(FILE_NAME)) {
        model.set('state', 'There is no file');
        return;
    }
    model.set('note', await documents.getFile(FILE_NAME).readText());
    model.set('state', 'Read');
}

export async function onDelete() {
    if (documents.contains(FILE_NAME)) await documents.getFile(FILE_NAME).remove();
    model.set('state', 'Deleted');
    showFiles();
}
