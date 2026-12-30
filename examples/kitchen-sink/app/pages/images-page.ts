import { fromObject, ImageSource, knownFolders, type NavigatedData, type Page, path } from '@nativescript/core';

const source = ImageSource.fromFileSync(path.join(knownFolders.currentApp().path, 'images', 'globe.png'));
const model = fromObject({
    url: 'https://raw.githubusercontent.com/github/explore/main/topics/nativescript/nativescript.png',
    data: `data:image/png;base64,${source.toBase64String('png')}`,
    source,
    saved: '',
});

export function onNavigatingTo({ object }: NavigatedData) {
    (object as Page).bindingContext = model;
}

export function onSave() {
    const file = path.join(knownFolders.documents().path, 'globe.png');
    const isSaved = model.get('source').saveToFile(file, 'png');
    model.set('saved', isSaved ? `Saved: ${file}` : 'Not saved');
}
