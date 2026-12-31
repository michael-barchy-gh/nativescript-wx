import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import wx from 'wx-node';
import { Animation, Application, Builder, Color, CoreTypes, GestureStateTypes, GestureTypes, Page, SwipeDirection } from '../src/index.js';
import { listenToPointer } from '../src/ui/gestures.js';
import { parseCss } from '../src/css.js';

const wait = (delay = 50) => new Promise((resolve) => setTimeout(resolve, delay));
const position = (view) => Object.values(view.desktop.GetPosition()).map((value) => Math.round(value / view.toPixels(1)));

async function show(xml, css = '', handlers = {}) {
    const view = Builder.parse(xml, handlers);
    view.cssRules = parseCss(css);
    Application.resetRootView({ create: () => view });
    await wait();
    return view;
}

/** Calls the handlers of a view with the events of a mouse, whose position is relative to the view. */
function createMouse(view) {
    const handlers = new Map();
    view.desktop.Bind = (type, handler) => handlers.set(type, handler);
    listenToPointer(view);
    delete view.desktop.Bind;
    const send = (type) => (x, y) => handlers.get(type)({ position: { x: view.toPixels(x), y: view.toPixels(y) }, Skip() {} });
    return {
        down: send(wx.wxEVT_LEFT_DOWN),
        up: send(wx.wxEVT_LEFT_UP),
        move: send(wx.wxEVT_MOTION),
        doubleClick: send(wx.wxEVT_LEFT_DCLICK),
        leave: send(wx.wxEVT_LEAVE_WINDOW),
    };
}

/** Records the gestures of a view. */
function record(view, names) {
    const events = [];
    view.on(names, (args) => events.push(args));
    return events;
}

const box = '<StackLayout><Label id="box" width="200" height="200" horizontalAlignment="left" /></StackLayout>';

before(async () => {
    Application.run({ create: () => Builder.parse('<StackLayout />') });
    await wait(500);
    Application.desktop.SetClientSize([Application.desktop.FromDIP(400), Application.desktop.FromDIP(600)]);
});
after(() => Application.desktop.Close());

test('A press without a move is a tap, also for the views around', async () => {
    const view = await show(box);
    const taps = record(view, GestureTypes.tap);
    const mouse = createMouse(view.getViewById('box'));
    mouse.down(20, 30);
    mouse.up(21, 30);
    assert.equal(taps.length, 1);
    assert.deepEqual([taps[0].eventName, taps[0].view, Math.round(taps[0].getX()), Math.round(taps[0].getY())], ['tap', view, 21, 30]);
    mouse.down(20, 30);
    mouse.move(60, 30);
    mouse.up(60, 30);
    view.isUserInteractionEnabled = false;
    mouse.down(20, 30);
    mouse.up(20, 30);
    assert.equal(taps.length, 1);
});

test('doubleTap replaces the taps', async () => {
    const label = (await show(box)).getViewById('box');
    const events = record(label, 'tap, doubleTap');
    const mouse = createMouse(label);
    mouse.down(20, 30);
    mouse.up(20, 30);
    mouse.doubleClick(20, 30);
    mouse.up(20, 30);
    await wait(400);
    mouse.down(20, 30);
    mouse.up(20, 30);
    await wait(400);
    assert.deepEqual(events.map(({ eventName }) => eventName), ['doubleTap', 'tap']);
});

test('pan, swipe and touch follow the mouse', async () => {
    const label = (await show(box)).getViewById('box');
    const pans = record(label, GestureTypes.pan);
    const swipes = record(label, 'swipe');
    const touches = record(label, 'touch');
    const mouse = createMouse(label);
    mouse.move(5, 5);
    mouse.down(150, 100);
    mouse.move(148, 100);
    mouse.move(100, 100);
    mouse.move(50, 90);
    mouse.up(50, 90);
    assert.deepEqual(pans.map(({ state }) => GestureStateTypes[state]), ['began', 'changed', 'ended']);
    assert.deepEqual([pans[1].deltaX, pans[1].deltaY].map(Math.round), [-100, -10]);
    assert.deepEqual(swipes.map(({ direction }) => direction), [SwipeDirection.left]);
    assert.deepEqual(touches.map(({ action }) => action), ['down', 'move', 'move', 'move', 'up']);
    mouse.down(150, 100);
    mouse.leave(-5000, 0);
    mouse.move(-5000, 0);
    assert.deepEqual([touches.at(-1).action, label.desktop.HasCapture()], ['move', true]);
    mouse.up(-5000, 0);
    assert.deepEqual([touches.at(-1).action, label.desktop.HasCapture()], ['up', false]);
    assert.deepEqual([GestureStateTypes[pans.at(-1).state], Math.round(pans.at(-1).deltaX), swipes.length], ['ended', -5150, 2]);
});

test('A press is cancelled when its view loses the mouse, or when a dialog opens', async () => {
    const view = await show(box);
    const label = view.getViewById('box');
    const events = record(label, 'touch, pan, swipe, tap');
    const mouse = createMouse(label);
    const checkCancelled = () => {
        assert.deepEqual(events.splice(0).slice(-2).map(({ action, state }) => action ?? state), ['cancel', GestureStateTypes.cancelled]);
        assert.equal(label.desktop.HasCapture(), false);
        mouse.move(90, 20);
        mouse.up(90, 20);
        assert.equal(events.length, 0);
    };
    const drag = () => {
        mouse.down(20, 20);
        mouse.move(100, 20);
    };
    drag();
    label.desktop.Enable(false);
    await wait();
    checkCancelled();
    label.desktop.Enable(true);
    drag();
    label.hidden = true;
    await wait();
    mouse.up(100, 20);
    assert.deepEqual([events.splice(0).at(-1).direction, label.desktop.HasCapture()], [SwipeDirection.right, false]);
    label.hidden = false;
    await wait();
    drag();
    label.showModal(new Page(), {}).closeModal();
    checkCancelled();
    mouse.down(20, 20);
    Application.resetRootView({ create: () => Builder.parse('<StackLayout />') });
    await wait();
    mouse.up(20, 20);
});

test('A native control keeps its own capture', async () => {
    const button = (await show('<StackLayout><Button id="button" /></StackLayout>')).getViewById('button');
    const touches = record(button, 'touch');
    const mouse = createMouse(button);
    mouse.down(5, 5);
    assert.equal(button.desktop.HasCapture(), false);
    mouse.leave(-5000, 0);
    assert.deepEqual(touches.map(({ action }) => action), ['down', 'cancel']);
});

test('longPress replaces the tap', async () => {
    const label = (await show(box)).getViewById('box');
    const events = record(label, 'tap, longPress');
    const mouse = createMouse(label);
    mouse.down(20, 30);
    await wait(600);
    mouse.up(20, 30);
    assert.deepEqual(events.map(({ eventName, state }) => [eventName, state]), [['longPress', 1], ['longPress', 3]]);
});

test('animate() changes the values of a view', async () => {
    const label = (await show(box)).getViewById('box');
    const start = position(label);
    const animation = label.animate({ translate: { x: 100, y: 40 }, backgroundColor: new Color('#0000ff'), duration: 200, curve: CoreTypes.AnimationCurve.linear });
    await wait(100);
    assert.ok(0 < label.translateX && 100 > label.translateX);
    await animation;
    assert.deepEqual([label.translateX, label.translateY, label.backgroundColor], [100, 40, '#0000ff']);
    assert.deepEqual(position(label), [start[0] + 100, start[1] + 40]);
    label.requestLayout();
    await wait();
    assert.deepEqual(position(label), [start[0] + 100, start[1] + 40]);
    await label.animate({ translate: { x: 0, y: 0 }, scale: { x: 0.5, y: 0.5 }, duration: 0 });
    await wait();
    assert.deepEqual([...position(label), label.desktop.GetSize().width], [start[0] + 50, start[1] + 50, Math.round(label.toPixels(100))]);
});

test('Animation plays one after the other, and can be cancelled', async () => {
    const target = (await show(box)).getViewById('box');
    const animation = new Animation([{ target, opacity: 0.5, duration: 50 }, { target, width: 100, duration: 5000 }], true);
    const promise = animation.play();
    await assert.rejects(animation.play(), /already playing/);
    await wait(200);
    assert.deepEqual([target.opacity, animation.isPlaying], [0.5, true]);
    promise.cancel();
    assert.equal(animation.isPlaying, false);
    await assert.rejects(promise, { name: 'AbortError' });
    animation.play();
    animation.cancel();
    await wait();
    await assert.rejects(target.animate({ backgroundColor: 'not a color' }));
});

test('opacity mixes the colours', async () => {
    const view = await show('<StackLayout backgroundColor="#ffffff"><Label id="box" color="#000000" backgroundColor="#ff0000" /></StackLayout>');
    const label = view.getViewById('box');
    label.opacity = 0.5;
    assert.equal(label.desktop.GetBackgroundColour(), 'rgb(255, 128, 128)');
    assert.equal(label.desktop.GetForegroundColour(), 'rgb(128, 128, 128)');
    label.opacity = 0;
    assert.equal(label.desktop.IsShown(), false);
    label.opacity = 1;
    assert.deepEqual([label.desktop.IsShown(), label.desktop.GetBackgroundColour()], [true, 'rgb(255, 0, 0)']);
});

test('A native control takes back its background', async () => {
    const view = await show('<StackLayout><Button /></StackLayout>');
    const [button] = view.children;
    const native = button.desktop.GetBackgroundColour();
    view.backgroundColor = 'red';
    button.backgroundColor = '#00ff00';
    assert.equal(button.desktop.GetBackgroundColour(), 'rgb(0, 255, 0)');
    button.backgroundColor = undefined;
    assert.equal(button.desktop.GetBackgroundColour(), native);
});

test('@keyframes', async () => {
    const css = `@keyframes slide { from { transform: translate(0, 0); } 50%, to { transform: translate(80, 0); opacity: 0.4; } }
        .forwards { animation: slide 100ms linear forwards; }
        .back { animation-name: slide; animation-duration: 0.1s; }
        .forever { animation: slide 100ms infinite alternate; }`;
    let ends = 0;
    const view = await show('<StackLayout><Label id="a" class="forwards" /><Label id="b" class="back" animationEnd="onEnd" /><Label id="c" class="forever" /></StackLayout>', css, { onEnd: () => ends++ });
    const [a, b, c] = view.children;
    await wait(300);
    assert.deepEqual([a.translateX, a.opacity, b.translateX, b.opacity, ends], [80, 0.4, 0, 1, 1]);
    c.translateX = 500;
    await wait();
    assert.ok(80 >= c.translateX);
    c.className = '';
    assert.equal(c.translateX, 0);
});

test('animate() accepts lengths with units', async () => {
    const label = (await show(box)).getViewById('box');
    const widths = [];
    label.on('widthChange', ({ value }) => widths.push(value));
    await label.animate({ width: '75%', translate: { x: { value: 40, unit: 'px' }, y: 0 }, duration: 100, curve: 'linear' });
    await wait();
    assert.ok(widths.slice(0, -1).every((width) => 200 <= width && 300 >= width));
    assert.equal(label.desktop.GetSize().width, Math.round(label.toPixels(300)));
    assert.equal(label.desktop.GetPosition().x, 40);
});

test('A window without a title bar is dragged by its views', async (context) => {
    const { windowOptions } = Application;
    const window = Application.desktop;
    const start = window.GetPosition();
    context.after(() => {
        Application.windowOptions = windowOptions;
        window.SetPosition([start.x, start.y]);
    });
    const view = await show(box);
    const mouse = createMouse(view.getViewById('box'));
    const drag = () => {
        window.SetPosition([100, 100]);
        mouse.down(10, 10);
        mouse.move(40, 30);
        mouse.up(40, 30);
        const { x, y } = window.GetPosition();
        return [x - 100, y - 100].map((value) => Math.round(value / view.toPixels(1)));
    };
    assert.deepEqual(drag(), [0, 0]);
    Application.windowOptions = { ...windowOptions, draggable: true };
    assert.deepEqual(drag(), [30, 20]);
    view.on('pan', () => {});
    assert.deepEqual(drag(), [0, 0]);
});
