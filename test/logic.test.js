import assert from 'node:assert/strict';
import test from 'node:test';
import { Builder, Label, Observable, ObservableArray } from '../src/index.js';
import { getStyle, parseCss } from '../src/css.js';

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
            <desktop><Label id="desktop" ios:text="no" desktop:text="yes" /></desktop>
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

test('An unknown component is an error', () => {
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
