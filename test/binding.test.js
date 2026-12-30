import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { Application, Builder, fromObject, fromObjectRecursive, Observable, ObservableArray, Trace } from '../src/index.js';

afterEach(() => Application.setResources({}));

/** Creates a Label whose text is bound, with its context. */
function bind(text, context, attributes = '') {
    const view = Builder.parse(`<StackLayout><Label text="${text}" ${attributes} /></StackLayout>`);
    view.bindingContext = context;
    return view.children[0];
}

test('A binding follows the objects inside its context', () => {
    const context = fromObjectRecursive({ user: { name: 'Ada', address: { city: 'London' } }, rows: [{ title: 'a' }] });
    const name = bind('{{ user.name }}', context);
    const city = bind(`{{ 'City: ' + user.address.city }}`, context);
    context.user.name = 'Grace';
    context.user.address.city = 'Paris';
    assert.deepEqual([name.text, city.text], ['Grace', 'City: Paris']);
    const old = context.user;
    context.user = fromObjectRecursive({ name: 'Alan', address: { city: 'Rome' } });
    assert.deepEqual([name.text, city.text], ['Alan', 'City: Rome']);
    old.name = 'nobody';
    context.user.name = 'Tim';
    assert.equal(name.text, 'Tim');
    assert.equal(old.hasListeners('propertyChange'), false);
});

test('A property of what does not exist is undefined', (context) => {
    const error = context.mock.method(console, 'error', () => {});
    const model = fromObject({ user: undefined });
    const label = bind('{{ user.address.city }}', model);
    assert.equal(label.text, undefined);
    model.user = { address: { city: 'Oslo' } };
    assert.equal(label.text, 'Oslo');
    assert.equal(bind(`{{ 'v1.x ' + (list ? .5 : 1.5) }}`, {}).text, 'v1.x 1.5');
    assert.equal(bind('{{ [...items].length }}', { items: [1, 2] }).text, 2);
    assert.equal(error.mock.callCount(), 0);
    bind('{{ list[0].name }}', {});
    assert.match(error.mock.calls[0].arguments[0], /^Binding: text="{{ list\[0\]\.name }}" of Label/);
    assert.throws(() => bind('{{ a + }}', {}), SyntaxError);
});

test('A binding follows an ObservableArray', () => {
    const items = new ObservableArray(['a']);
    const label = bind(`{{ items.length + ' items' }}`, fromObject({ items }));
    const joined = bind(`{{ items.join('-') }}`, fromObject({ items }));
    items.push('b');
    items.setItem(0, 'c');
    assert.deepEqual([label.text, joined.text], ['2 items', 'c-b']);
});

test('Converters', () => {
    const upper = { toView: (value, end = '') => value.toUpperCase() + end, toModel: (value) => value.toLowerCase() };
    Application.setResources({ upper, repeat: (value, count) => value.repeat(count) });
    const model = fromObject({ name: 'ada', count: 2, twice: (value) => value + value, isOn: false });
    assert.equal(bind(`{{ name | upper('!') }}`, model).text, 'ADA!');
    assert.equal(bind('{{ name | upper | repeat(count) }}', model).text, 'ADAADA');
    assert.equal(bind('{{ name | twice }}', model).text, 'adaada');
    assert.equal(bind(`{{ isOn || 'a|b' }}`, model).text, 'a|b');
    const label = bind('{{ name, name | upper }}', model);
    label.setFromNative('text', 'GRACE');
    assert.deepEqual([model.name, label.text], ['grace', 'GRACE']);
    bind('{{ name | twice }}', model).setFromNative('text', 'x');
    bind('{{ name, name, false }}', model).setFromNative('text', 'x');
    bind('{{ sourceProperty = name, twoWay = false }}', model).setFromNative('text', 'x');
    assert.equal(model.name, 'grace');
});

test('A change of the user goes to an object inside the context', () => {
    const model = fromObjectRecursive({ user: { name: 'Ada' }, plain: 1 });
    const plain = { user: { name: 'Ada' } };
    bind('{{ user.name }}', model).setFromNative('text', 'Grace');
    bind('{{ user.name }}', plain).setFromNative('text', 'Alan');
    assert.deepEqual([model.user.name, plain.user.name], ['Grace', 'Alan']);
});

test('bindingContext, $parent and $parents', () => {
    const model = fromObjectRecursive({ title: 'Users', user: { name: 'Ada' } });
    const view = Builder.parse(`<GridLayout><StackLayout bindingContext="{{ user }}">
        <Label text="{{ name }}" /><Label text="{{ $parents['GridLayout'].title + $value.name }}" /><Label text="{{ $parent.name }}" />
        <Label text="{{ $parents[1].title }}" />
    </StackLayout></GridLayout>`);
    view.bindingContext = model;
    const texts = () => view.children[0].children.map(({ text }) => text);
    assert.deepEqual(texts(), ['Ada', 'UsersAda', 'Ada', 'Users']);
    model.title = 'All ';
    model.user = fromObject({ name: 'Grace' });
    assert.deepEqual(texts(), ['Grace', 'All Grace', 'Grace', 'All ']);
    view.bindingContext = fromObjectRecursive({ title: 'New ', user: { name: 'Tim' } });
    assert.deepEqual(texts(), ['Tim', 'New Tim', 'Tim', 'New ']);
});

test('A listener keeps its object', () => {
    class Model extends Observable {
        #count = 0;
        add() {
            this.#count++;
            return this.#count;
        }
        get count() {
            return this.#count;
        }
    }
    const model = new Model();
    const context = { model, add: () => assert.fail('wrong object') };
    bind('text', context, 'tap="{{ model.add }}"').notify({ eventName: 'tap' });
    bind('text', model, 'tap="{{ add }}"').notify({ eventName: 'tap' });
    assert.equal(bind('{{ add() }}', model).text, 3);
});

test('bind() and unbind()', () => {
    const [label, source] = [bind('', {}), fromObject({ name: 'Ada' })];
    label.bind({ sourceProperty: 'name', targetProperty: 'text', twoWay: true }, source);
    label.bindingContext = { name: 'other' };
    source.name = 'Grace';
    assert.equal(label.text, 'Grace');
    label.setFromNative('text', 'Tim');
    assert.equal(source.name, 'Tim');
    label.unbind('text');
    source.name = 'Alan';
    assert.equal(label.text, 'Tim');
    assert.equal(source.hasListeners('propertyChange'), false);
});

test('fromObject() notifies once', () => {
    const model = fromObject({ count: 1 });
    let changes = 0;
    model.on('propertyChange', () => changes++);
    model.set('count', 2);
    model.set('other', 3);
    assert.deepEqual([model.count, model.other, changes], [2, 3, 2]);
});

test('Trace writes the enabled categories, and the errors', () => {
    const messages = [];
    const writer = { write: (message) => messages.push(message) };
    const { categories, messageType } = Trace;
    Trace.clearWriters();
    Trace.addWriter(writer);
    Trace.write('disabled', categories.Debug);
    Trace.setCategories(categories.concat(categories.Debug, categories.Style));
    Trace.enable();
    Trace.write('debug', categories.Debug);
    Trace.write('layout', categories.Layout);
    Trace.disable();
    Trace.write('error', categories.Layout, messageType.error);
    Trace.removeWriter(writer);
    Trace.addWriter(new Trace.ConsoleWriter());
    assert.deepEqual(messages, ['debug', 'error']);
    assert.throws(() => Trace.error('failed'), /failed/);
});
