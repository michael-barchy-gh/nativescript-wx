import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { Application, Builder, Frame, Page } from '../src/index.js';
import { parseCss } from '../src/css.js';
import { correctSize } from '../src/ui/text-flow.js';
import { getGradientColor, parseBackgroundImage, parseShadows } from '../src/ui/background.js';
import { hasImageBehind } from '../src/ui/box.js';

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const wait = (delay = 50) => new Promise((resolve) => setTimeout(resolve, delay));

async function show(view, css = '') {
    view.cssRules = parseCss(css);
    Application.resetRootView({ create: () => view });
    await wait();
    return view;
}

before(async () => {
    Application.run({ create: () => Builder.parse('<StackLayout />') });
    await wait(500);
    Application.desktop.SetClientSize([Application.desktop.FromDIP(400), Application.desktop.FromDIP(600)]);
});
after(() => Application.desktop.Close());

test('Gradients and shadows are checked', () => {
    assert.equal(getGradientColor('linear-gradient(to right, #000000, red, rgba(200, 100, 50, 1) 80%)'), 'rgb(100, 50, 25)');
    assert.equal(getGradientColor('url(a.png)'), undefined);
    assert.equal(parseBackgroundImage('none'), '');
    assert.throws(() => parseBackgroundImage('linear-gradient(red)'), /Wrong gradient/);
    const [shadow, ...others] = parseShadows('-1 2 4 rgba(0, 0, 0, 0.5), inset 0 0 2 red, 0 1');
    assert.deepEqual([shadow.x, shadow.y, shadow.blur, shadow.spread, shadow.color], [-1, 2, 4, 0, 'rgba(0, 0, 0, 0.5)']);
    assert.deepEqual([others.length, others[0].color, parseShadows('none').length], [1, 'black', 0]);
    assert.throws(() => parseShadows('red'), /Wrong shadow/);
});

test('CSS keeps the negative numbers and the images', () => {
    assert.equal(parseCss('Label { text-shadow: 2 2 #cbd5e1 /* grey */; }')[0].values.textShadow, '2 2 #cbd5e1');
    const [{ values }] = parseCss('Label { box-shadow: -4 -4 8px -2px blue; margin: 1 -2 -3; background: linear-gradient(45deg, red, blue); animation: a1-2 1s; }');
    assert.deepEqual([values.boxShadow, values.margin, values.animation], ['-4 -4 8px -2px blue', '1 -2 -3', 'a1-2 1s']);
    assert.match(values.backgroundImage, /^linear-gradient\(45deg,\s*red,\s*blue\)$/);
});

test('A gradient or an image is seen behind the views without a background', async (context) => {
    const warn = context.mock.method(console, 'warn', () => {});
    const view = await show(Builder.parse(`<StackLayout class="page"><Label text="a" /><StackLayout><Label text="b" /></StackLayout>
        <StackLayout class="opaque"><Label text="c" /></StackLayout><Button text="d" />
        ${['cover', 'contain', '50% 20', 'auto'].map((size) => `<StackLayout class="image" backgroundSize="${size}" />`).join('')}
        <StackLayout backgroundImage="~/none.png" height="5" /></StackLayout>`), `
        .page { background: linear-gradient(to bottom right, white, transparent 30%, black); border-width: 2; border-radius: 5; }
        .opaque { background-color: yellow; } .image { background-image: url("${PNG}"); height: 20; background-position: right 10; }`);
    const [first, inner, opaque, button] = view.children;
    assert.deepEqual([first, inner.children[0], opaque.children[0]].map(hasImageBehind), [true, true, false]);
    assert.deepEqual([first, inner.children[0], opaque.children[0]].map((label) => label.paintsBox), [true, true, false]);
    assert.equal(button.desktop.GetClassName(), 'wxButton');
    for (let i = 0; 40 > i && !warn.mock.callCount(); i++) await wait();
    assert.equal(warn.mock.callCount(), 1);
    view.backgroundImage = 'none';
    assert.equal(hasImageBehind(first), false);
});

test('accessibilityLabel', async () => {
    const view = await show(Builder.parse(`<StackLayout accessibilityLabel="Page"><Image accessibilityLabel="Logo" />
        <Label text="7" padding="2" /><Label text="8" padding="2" accessibilityLabel="8 messages" /><Label text="9" accessibilityLabel="no" /></StackLayout>`));
    assert.deepEqual([view, ...view.children].map(({ desktop }) => desktop.GetLabel()), ['Page', 'Logo', '7', '8 messages', '9']);
});

test('Transitions between pages', async () => {
    const events = [];
    const create = (id) => () => {
        const page = Object.assign(new Page(), { id, content: Builder.parse('<StackLayout><Label text="a" /></StackLayout>') });
        page.on('navigatedTo, navigatedFrom', ({ eventName }) => events.push(`${id} ${eventName}`));
        return page;
    };
    const frame = await show(Object.assign(new Frame(), { defaultPage: { create: create('a') } }));
    const first = frame.currentPage;
    const { width } = frame.desktop.GetClientSize();
    events.length = 0;
    frame.navigate({ create: create('b'), transition: { name: 'slide', duration: 800, curve: 'linear' } });
    const second = frame.currentPage;
    assert.deepEqual([second.desktop.GetPosition().x, events.length], [width, 0]);
    await wait(300);
    const { x } = second.desktop.GetPosition();
    assert.ok(0 < x && x < width);
    assert.equal(first.desktop.GetPosition().x, x - width);
    frame.layoutRoot();
    assert.equal(second.desktop.GetPosition().x, x);
    await wait(1000);
    assert.deepEqual([second.desktop.GetPosition().x, first.desktop.IsShown()], [0, false]);
    assert.deepEqual(events.splice(0), ['a navigatedFrom', 'b navigatedTo']);

    frame.navigate({ create: create('c'), transition: 'fade', clearHistory: false });
    assert.deepEqual([frame.currentPage.desktop.IsShown(), second.desktop.IsShown()], [false, true]);
    frame.goBack();
    assert.deepEqual(events.splice(0), ['b navigatedFrom', 'c navigatedTo']);
    await wait(450);
    assert.deepEqual(events.splice(0), ['c navigatedFrom', 'b navigatedTo']);
    assert.deepEqual([frame.currentPage, frame.children.length, second.desktop.IsShown()], [second, 2, true]);

    frame.goBack();
    await wait(100);
    assert.ok(0 > first.desktop.GetPosition().x);
    frame.transition = 'slideTop';
    frame.navigate({ create: create('d'), animated: false });
    assert.deepEqual([frame.children.length, frame.currentPage.desktop.GetPosition().y], [2, 0]);
    frame.navigate({ create: create('e'), transition: 'unknown' });
    assert.equal(events.at(-1), 'e navigatedTo');
    frame.navigate({ create: create('f') });
    assert.ok(0 < frame.currentPage.desktop.GetPosition().y);
    Application.resetRootView({ create: () => Builder.parse('<StackLayout />') });
    await wait(400);
});

test('The size of a symbol is the one which is painted', () => {
    const window = { FromDIP: (value) => value, SetFont() {}, GetTextExtent: () => ({ width: 23, height: 35 }) };
    const gc = { GetTextExtent: () => ({ width: 39.02, height: 39.9 }) };
    const font = {};
    assert.equal(correctSize(window, gc, font, 'AC é…'), false);
    assert.equal(correctSize(window, gc, font, '⌫'), true);
    assert.equal(correctSize(window, gc, font, '⌫'), false);
});
