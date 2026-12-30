import { fromObject, ImageSource, knownFolders, type NavigatedData, type Page, path } from '@nativescript/core';

let source: ImageSource | null = null;
try {
    source = ImageSource.fromFileSync(path.join(knownFolders.currentApp().path, 'images', 'globe.png'));
} catch (error) {
    console.error('images: cannot load globe.png', error);
}

const model = fromObject({
    url: 'https://raw.githubusercontent.com/github/explore/main/topics/nativescript/nativescript.png',
    data: source ? `data:image/png;base64,${source.toBase64String('png')}` : '',
    source: source ?? new ImageSource(),
    saved: '',
});

export function onNavigatingTo({ object }: NavigatedData) {
    (object as Page).bindingContext = model;
}

export function onSave() {
    const source = model.get('source') as ImageSource;
    if (!source) return;
    const file = path.join(knownFolders.documents().path, 'globe.png');
    const isSaved = source.saveToFile(file, 'png');
    model.set('saved', isSaved ? `Saved: ${file}` : 'Not saved');
}