import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import wx from 'wx-node';
import { Application, Builder, Page, Screen } from '../src/index.js';
import { parseCss } from '../src/css.js';
import { listenToPointer } from '../src/ui/gestures.js';

const wait = (delay = 50) => new Promise((resolve) => setTimeout(resolve, delay));

async function show(xml, css = '') {
    const view = Builder.parse(xml);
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

test('CSS states', async () => {
    const view = await show('<StackLayout><Button isEnabled="false" /><Switch /><TextField /><Label /></StackLayout>', `
        Label, Switch, TextField, Button { color: black; }
        Button:disabled { color: #111111; } Switch:checked { color: #222222; } TextField:focus { color: #333333; }
        .on:highlighted Label, Label:first-child { color: #444444; } Label:loading { color: #555555; }
        Label:not(.x):last-child { font-size: 20; } Label::before, Label:lang(fr) { font-size: 40; }`);
    const [button, box, field, label] = view.children;
    const colors = () => view.children.map(({ color }) => color);
    assert.deepEqual(colors(), ['#111111', 'black', 'black', 'black']);
    assert.equal(label.fontSize, 20);
    button.isEnabled = true;
    box.checked = true;
    view.className = 'on';
    view.addPseudoClass('highlighted');
    field.addPseudoClass('focus');
    assert.deepEqual(colors(), ['black', '#222222', '#333333', '#444444']);
    assert.equal(label.desktop.GetForegroundColour(), 'rgb(68, 68, 68)');
    view.deletePseudoClass('highlighted');
    label.addPseudoClass('loading');
    box.checked = false;
    field.deletePseudoClass('focus');
    assert.deepEqual(colors(), ['black', 'black', 'black', '#555555']);
});

test('A press highlights a view', async () => {
    const view = await show('<StackLayout><Label /></StackLayout>', 'Label:pressed { color: red; }');
    const [label] = view.children;
    const handlers = new Map();
    label.desktop.Bind = (type, handler) => handlers.set(type, handler);
    listenToPointer(label);
    delete label.desktop.Bind;
    const color = label.desktop.GetForegroundColour();
    const send = (type) => handlers.get(type)({ position: { x: 1, y: 1 }, Skip() {} });
    send(wx.wxEVT_LEFT_DOWN);
    assert.deepEqual([label.color, view.cssPseudoClasses.has('highlighted')], ['red', true]);
    send(wx.wxEVT_LEFT_UP);
    assert.deepEqual([label.color, view.cssPseudoClasses.has('highlighted')], [undefined, false]);
    assert.equal(label.desktop.GetForegroundColour(), color);
});

test('addCss()', async () => {
    const view = await show('<StackLayout><Label /></StackLayout>');
    const [label] = view.children;
    Application.addCss('Label { color: red; font-size: 30; }');
    view.addCss('Label { color: blue; }');
    assert.deepEqual([label.color, label.fontSize], ['blue', 30]);
    label.addCss('Label { color: green; }');
    assert.equal(label.color, 'green');
    Application.cssRules = [];
});

test('hidden leaves no room', async () => {
    const view = await show('<StackLayout><Label height="30" hidden="true" /><Label height="30" /></StackLayout>');
    const [first, second] = view.children;
    assert.deepEqual([first.isCollapsed, first.desktop.IsShown(), second.getLocationRelativeTo(view)], [true, false, { x: 0, y: 0 }]);
    first.hidden = false;
    await wait();
    assert.deepEqual([first.desktop.IsShown(), second.getLocationRelativeTo(view).y], [true, 30]);
});

test('Locations, sizes and children of a view', async () => {
    const view = await show(`<GridLayout columns="100, *" rows="40, *">
        <StackLayout row="1" column="1" columnSpan="1" padding="5"><Label height="10" /></StackLayout>
    </GridLayout>`);
    const [box] = view.children;
    const [label] = box.children;
    assert.deepEqual([box.col, box.getLocationInWindow(), label.getLocationRelativeTo(box)], [1, { x: 100, y: 40 }, { x: 5, y: 5 }]);
    const [onScreen, root] = [label.getLocationOnScreen(), view.getLocationOnScreen()];
    assert.deepEqual([onScreen.x - root.x, onScreen.y - root.y].map(Math.round), [105, 45]);
    assert.equal(box.getMeasuredWidth(), Math.round(box.toPixels(300)));
    assert.equal(new Page().getLocationOnScreen(), undefined);
    const seen = [];
    (await show('<StackLayout><Label id="a" /><Label id="b" /><Label id="c" /></StackLayout>')).eachChild(({ id }) => {
        seen.push(id);
        return 'b' !== id;
    });
    assert.deepEqual(seen, ['a', 'b']);
});

test('ScrollView gives and changes its position', async () => {
    const view = await show('<ScrollView><StackLayout><Label height="2000" /></StackLayout></ScrollView>');
    const events = [];
    view.on('scroll', ({ scrollX, scrollY }) => events.push([scrollX, scrollY]));
    assert.deepEqual([view.verticalOffset, Math.round(view.scrollableHeight), view.scrollableWidth], [0, 1400, 0]);
    view.scrollToVerticalOffset(500, false);
    assert.ok(6 > Math.abs(500 - view.verticalOffset));
    assert.deepEqual(events, [[0, view.verticalOffset]]);
    view.layoutRoot();
    assert.ok(6 > Math.abs(-500 - view.content.getLocationRelativeTo(view).y));
    view.scrollToVerticalOffset(99999);
    assert.ok(11 > Math.abs(view.scrollableHeight - view.verticalOffset));
    view.scrollToVerticalOffset(-5);
    assert.equal(view.verticalOffset, 0);
    assert.equal(events.length, 3);
});

test('Screen is the window of the app', () => {
    const { widthDIPs, heightDIPs, widthPixels, scale } = Screen.mainScreen;
    assert.deepEqual([Math.round(widthDIPs), Math.round(heightDIPs)], [400, 600]);
    assert.equal(widthPixels, widthDIPs * scale);
});
