import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import wx from 'wx-node';
import { Application, Builder, fromObject, ImageSource } from '../src/index.js';
import { parseCss } from '../src/css.js';

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const wait = (delay = 50) => new Promise((resolve) => setTimeout(resolve, delay));
const events = [];

async function show(xml, css = '') {
    const view = Builder.parse(xml);
    view.cssRules = parseCss(css);
    Application.resetRootView({ create: () => view });
    await wait();
    return view;
}

before(async () => {
    const names = 'launch, displayed, suspend, background, foreground, resume, systemAppearanceChanged, exit';
    Application.on(names, ({ eventName, newValue }) => events.push(newValue ?? eventName));
    Application.run({ create: () => Builder.parse('<StackLayout />') });
    await wait(500);
    Application.desktop.SetClientSize([Application.desktop.FromDIP(400), Application.desktop.FromDIP(600)]);
});
after(async () => {
    events.length = 0;
    Application.desktop.Close();
    await wait();
    assert.deepEqual(events, ['suspend', 'background', 'exit']);
});

test('The app is suspended while its window is minimized', async () => {
    assert.deepEqual(events.splice(0), ['launch', 'displayed', 'foreground', 'resume']);
    Application.desktop.Iconize(true);
    await wait(300);
    assert.equal(Application.inBackground, true);
    Application.desktop.Iconize(false);
    await wait(300);
    assert.deepEqual(events.splice(0), ['suspend', 'background', 'foreground', 'resume']);
});

test('The theme changes the styles', async () => {
    assert.match(Application.systemAppearance(), /^(light|dark)$/);
    Application.setSystemAppearance('light');
    const view = await show('<StackLayout class="page"><Label /></StackLayout>', `
        .page.ns-root Label { color: black; } .ns-dark Label { font-size: 30; }
        @media (prefers-color-scheme: dark) { .page.ns-root Label { color: white; } }`);
    const [label] = view.children;
    assert.deepEqual([label.color, label.fontSize], ['black', 14]);
    events.length = 0;
    Application.setSystemAppearance('dark');
    assert.deepEqual([label.color, label.fontSize, ...events], ['white', 30, 'dark']);
    Application.setSystemAppearance('light');
    assert.deepEqual([label.color, label.fontSize], ['black', 14]);
});

test('Text properties', async () => {
    const view = await show(`<StackLayout textTransform="uppercase">
        <Label text="hello you" /><Button text="ok go" textTransform="capitalize" />
        <Label horizontalAlignment="left" text="spaced" /><Label horizontalAlignment="left" text="spaced" letterSpacing="0.5" />
        <Label text="one&#10;two" lineHeight="40" /><Label text="${'word '.repeat(90)}" maxLines="2" textWrap="true" />
        <Label text="${'word '.repeat(90)}" maxLines="1" /><Label text="hello" padding="10 20" />
        <Label text="" maxLines="1" /><Label text="${'word '.repeat(90)}" class="wrapped" />
    </StackLayout>`, '.wrapped { white-space: normal; }');
    const [label, button, plain, spaced, tall, cut, single, padded, empty, wrapped] = view.children;
    const { height: line } = single.getActualSize();
    assert.deepEqual([label.desktop.GetLabel(), button.desktop.GetLabel()], ['HELLO YOU', 'Ok Go']);
    assert.ok(2 > Math.abs(spaced.getActualSize().width - plain.getActualSize().width - 6 * 7));
    assert.equal(Math.round(tall.getActualSize().height), 80);
    assert.ok(1 > Math.abs(2 * line - cut.getActualSize().height));
    assert.ok(1 > Math.abs(line + 20 - padded.getActualSize().height));
    assert.equal(empty.getActualSize().height, line);
    assert.ok(3 * line < wrapped.getActualSize().height);
    cut.maxLines = 1;
    await wait();
    assert.equal(cut.getActualSize().height, line);
});

test('Fields filter and format what is entered', async () => {
    const view = await show(`<StackLayout><TextField keyboardType="integer" text="{{ age }}" />
        <TextField updateTextTrigger="focusLost" text="{{ name }}" /><TextField id="code" /></StackLayout>`);
    const model = fromObject({ age: '1', name: 'Ada' });
    view.bindingContext = model;
    const [age, name, code] = view.children;
    age.desktop.SetValue('1a2-3');
    assert.deepEqual([age.desktop.GetValue(), model.age], ['123', '123']);
    name.desktop.SetValue('Grace');
    assert.equal(model.name, 'Ada');
    wx.wxPostEvent(name.desktop, wx.wxEVT_KILL_FOCUS);
    name.commitText();
    assert.equal(model.name, 'Grace');
    code.valueFormatter = (text) => `${text.replaceAll('-', '').toUpperCase()}-`;
    code.desktop.SetValue('ab');
    assert.deepEqual([code.text, code.desktop.GetValue()], ['AB-', 'AB-']);
    age.setSelection(0, 3);
    assert.equal(age.desktop.GetStringSelection(), '123');
    age.setSelection(3);
    assert.deepEqual([age.desktop.GetStringSelection(), age.desktop.GetValue()], ['', '123']);
});

test('A border has its own width and colour on each side', async () => {
    const view = await show(`<StackLayout><StackLayout class="box"><Label height="10" /></StackLayout>
        <Label class="badge" text="1" /></StackLayout>`, `
        .box { border-width: 2 4; border-left-width: 8; border-color: red rgb(0, 128, 0); border-bottom-color: blue; border-radius: 6 0; }
        .badge { border-width: 0 0 1 0; border-color: gray; border-top-left-radius: 200; background-color: yellow; }`);
    const [box, badge] = view.children;
    const [label] = box.children;
    const { x, y } = label.getLocationRelativeTo(box);
    assert.deepEqual([x, y, Math.round(label.getActualSize().width), Math.round(box.getActualSize().height)], [8, 2, 388, 14]);
    assert.equal(badge.borderTopLeftRadius, 200);
    box.borderRadius = 20;
    box.borderWidth = '1 2 3';
    await wait();
    assert.equal(Math.round(box.getActualSize().height), 14);
    assert.throws(() => (box.borderWidth = '1 wide'));
});

test('ImageSource', async () => {
    const folder = mkdtempSync(path.join(tmpdir(), 'image-'));
    const file = path.join(folder, 'a.png');
    try {
        const source = ImageSource.fromBase64Sync(`data:image/png;base64,${PNG}`);
        assert.deepEqual([source.width, source.height, source.toBase64String('png')], [1, 1, PNG]);
        assert.equal(source.saveToFile(file, 'png'), true);
        assert.equal(readFileSync(file, 'base64'), PNG);
        assert.throws(() => source.saveToFile(file, 'jpg'), /own format/);
        assert.equal(await source.saveToFileAsync(path.join(folder, 'none', 'a.png'), 'png'), false);
        assert.equal((await ImageSource.fromFile(file)).toBase64String('png'), PNG);
        assert.equal((await ImageSource.fromData(new Uint8Array(readFileSync(file)).buffer)).width, 1);
        writeFileSync(file, 'text');
        assert.deepEqual([ImageSource.fromFileSync(file), ImageSource.fromFileSync(`${file}x`), ImageSource.fromBase64Sync('AAAA')], [null, null, null]);
    } finally {
        rmSync(folder, { recursive: true });
    }
    const view = await show(`<StackLayout><Image src="data:image/png;base64,${PNG}" /></StackLayout>`);
    assert.equal(view.children[0].size.width, 1);
});
