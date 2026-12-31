import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { Builder, Color, Label, Length, PercentLength, Observable, ObservableArray } from '../src/index.js';
import { getStyle, parseCss } from '../src/css.js';
import { readCss } from '../src/files.js';

test('Observable notifies its changes', () => {
    const changes = [];
    const model = Observable.fromObject({ count: 1 });
    model.on('propertyChange', ({ propertyName, value, oldValue }) => changes.push([propertyName, value, oldValue]));
    model.count = 2;
    model.set('count', 2);
    model.set('name', 'Ada');
    assert.deepEqual(changes, [
        ['count', 2, 1],
        ['name', 'Ada', undefined],
    ]);
});

test('ObservableArray notifies its changes', () => {
    const changes = [];
    const items = new ObservableArray(['a', 'b']);
    items.on('change', ({ index, removed, addedCount }) => changes.push([index, removed, addedCount]));
    items.push('c');
    items.shift();
    assert.deepEqual([...items], ['b', 'c']);
    assert.deepEqual(changes, [
        [2, [], 1],
        [0, ['a'], 0],
    ]);
});

test('XML gives views with bindings and listeners', () => {
    const taps = [];
    const model = Observable.fromObject({ count: 1, onAdd: () => taps.push('model') });
    const view = Builder.parse(
        `<StackLayout>
            <Label id="label" text="{{ 'Count: ' + count }}" />
            <Button id="bound" tap="{{ onAdd }}" />
            <Button id="named" tap="onTap" />
            <android><Label id="android" /></android>
            <Label id="desktop" desktop:text="yes" ios:text="no" text="no" />
        </StackLayout>`,
        { onTap: () => taps.push('page') },
    );
    view.bindingContext = model;
    model.count = 2;
    view.getViewById('bound').raiseTap();
    view.getViewById('named').raiseTap();
    assert.equal(view.getViewById('label').text, 'Count: 2');
    assert.deepEqual(taps, ['model', 'page']);
    assert.equal(view.getViewById('android'), undefined);
    assert.equal(view.getViewById('desktop').text, 'yes');
});

test('An attribute can be for one system', () => {
    const [system, other] = { win32: ['windows', 'macos'], darwin: ['macos', 'linux'], linux: ['linux', 'windows'] }[process.platform];
    const view = Builder.parse(`<Label ${system}:text="system" ${other}:text="other" desktop:text="desktop" text="{{ all }}" ${other}:color="red" />`);
    view.bindingContext = { all: 'all' };
    assert.deepEqual([view.text, view.color], ['system', undefined]);
});

test('An unknown component is an error', () => {
    assert.throws(() => Builder.parse('<StackLayout><desktop /></StackLayout>'), /<desktop>/);
    assert.throws(() => Builder.parse('<StackLayout><MapView /></StackLayout>'), /<MapView> has no desktop version/);
});

test('CSS follows the specificity of the selectors', () => {
    const view = Builder.parse('<StackLayout class="card"><Label id="title" class="big" /></StackLayout>');
    const rules = parseCss(`
        #title { color: red; }
        .card > .big { font-size: 20; color: blue; }
        Label { font-size: 10; text-align: center; }
        Label:highlighted { color: green; }
    `);
    const label = view.getViewById('title');
    assert.ok(label instanceof Label);
    assert.deepEqual(getStyle(label, rules), { color: 'red', fontSize: '20', textAlignment: 'center' });
});

test('Color reads texts and numbers', () => {
    const read = ({ a, r, g, b }) => [a, r, g, b];
    assert.deepEqual(read(new Color('#f80')), [255, 255, 136, 0]);
    assert.deepEqual(read(new Color('#11223380')), [128, 17, 34, 51]);
    assert.deepEqual(read(new Color('rgba(1, 2, 3, 0.5)')), [128, 1, 2, 3]);
    assert.deepEqual(read(new Color(0xff102030)), [255, 16, 32, 48]);
    assert.equal(new Color(128, 17, 34, 51).hex, '#11223380');
});

test('@keyframes are not rules', () => {
    const rules = parseCss('@keyframes a { from, 50% { opacity: 0; } to { transform: scale(2) translateX(5); } } Label { color: red; }');
    assert.equal(rules.length, 2);
    assert.deepEqual(getStyle(new Label(), rules), { color: 'red' });
    assert.deepEqual(rules[0].frames.map(({ offset }) => offset), [0, 0.5, 1]);
    assert.deepEqual([rules[0].frames[2].values.scaleX, rules[0].frames[2].values.translateX], [2, 5]);
});

test('Length reads and writes texts', () => {
    const texts = ['auto', '10', ' -1.5dip ', '20px', '2rem', '7%'];
    const lengths = texts.map(PercentLength.parse);
    assert.deepEqual(lengths.slice(0, 5), ['auto', 10, -1.5, { value: 20, unit: 'px' }, 32]);
    assert.deepEqual(lengths.map(PercentLength.convertToString), ['auto', '10', '-1.5', '20px', '32', '7%']);
    assert.deepEqual([Length.parse(12), Length.parse(undefined)], [12, undefined]);
    assert.throws(() => Length.parse('wide'), /Invalid length: wide/);
    for (const text of ['%', '50%x', '']) assert.throws(() => PercentLength.parse(text), /Invalid length/);
    assert.throws(() => Length.toDevicePixels(10), /once the app runs/);
    Length.setRootFontSize(10);
    assert.deepEqual([Length.getRootFontSize(), Length.parse('2rem')], [10, 20]);
    Length.setRootFontSize(16);
});

test('Length.equals()', () => {
    const [dip, px] = ['dip', 'px'].map((unit) => ({ value: 10, unit }));
    const results = [[10, dip], [10, px], [px, { ...px }], ['auto', 'auto'], ['auto', 10], [10, undefined]];
    assert.deepEqual(results.map(([a, b]) => Length.equals(a, b)), [true, false, true, true, false, false]);
});

test('The style sheets of the platform are added', (context) => {
    const [system, other] = { win32: ['windows', 'macos'], darwin: ['macos', 'linux'], linux: ['linux', 'windows'] }[process.platform];
    const folder = mkdtempSync(path.join(tmpdir(), 'css-'));
    context.after(() => rmSync(folder, { recursive: true }));
    const write = (name, text) => writeFileSync(path.join(folder, name), text);
    write(`app.${system}.css`, 'Label { font-size: 3; }');
    write(`app.${other}.css`, 'Label { font-size: 4; }');
    write('app.desktop.css', 'Label { font-size: 2; color: red; }');
    write('app.css', 'Label { font-size: 1; color: blue; opacity: 0.5; }');
    const { fontSize, color, opacity } = getStyle(new Label(), parseCss(readCss(path.join(folder, 'app'))));
    assert.deepEqual([fontSize, color, opacity], ['3', 'red', '0.5']);
});
