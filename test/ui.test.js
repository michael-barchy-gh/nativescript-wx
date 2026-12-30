import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';
import wx from 'wx-node';
import { Application, Builder, confirm, Frame, Http, ImageSource, Page } from '../src/index.js';

const wait = (delay = 50) => new Promise((resolve) => setTimeout(resolve, delay));
const size = (view) => Object.values(view.getActualSize()).map(Math.round);

/** Shows views in the window of the app. */
async function show(xml, context) {
    const view = Builder.parse(xml);
    view.bindingContext = context;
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

test('GridLayout shares the room', async () => {
    const view = await show(`<GridLayout rows="50, *" columns="100, *, 2*">
        <Label id="a" />
        <Label id="b" row="1" col="1" />
        <Label id="c" row="1" col="2" margin="10 20" />
        <Label id="d" colSpan="3" />
    </GridLayout>`);
    const sizes = ['a', 'b', 'c', 'd'].map((id) => size(view.getViewById(id)));
    assert.deepEqual(sizes, [[100, 50], [100, 550], [160, 530], [400, 50]]);
});

test('Layouts place their children', async () => {
    const view = await show(`<StackLayout padding="10">
        <WrapLayout id="wrap"><Label width="200" height="20" /><Label width="200" height="20" /></WrapLayout>
        <AbsoluteLayout id="absolute"><Label left="30" top="40" width="10" height="10" /></AbsoluteLayout>
        <StackLayout id="row" orientation="horizontal"><Label width="30" height="15" /><Label width="30" height="25" /></StackLayout>
        <Label id="gone" visibility="collapse" height="99" />
    </StackLayout>`);
    const sizes = ['wrap', 'absolute', 'row', 'gone'].map((id) => size(view.getViewById(id)));
    assert.deepEqual(sizes, [[380, 40], [380, 50], [380, 25], [380, 0]]);
});

test('WrapLayout gives the same size to its children', async () => {
    const view = await show(`<WrapLayout itemWidth="150" itemHeight="40">${'<Label text="a" />'.repeat(3)}</WrapLayout>`);
    assert.deepEqual(view.children.map((child) => [...size(child), child.bounds.x, child.bounds.y]), [[150, 40, 0, 0], [150, 40, 150, 0], [150, 40, 0, 40]]);
});

test('ScrollView gives its content all the height it needs', async () => {
    const view = await show('<ScrollView><StackLayout><Label height="2000" /></StackLayout></ScrollView>');
    assert.equal(size(view.content)[1], 2000);
});

test('Controls show their values', async () => {
    const view = await show(`<StackLayout>
        <TextField id="field" text="{{ name }}" hint="Name" maxLength="9" />
        <TextField secure="true" text="secret" />
        <TextView height="60" text="Text" editable="false" />
        <Switch id="switch" checked="{{ on }}" />
        <Slider id="slider" minValue="10" maxValue="200" value="150" />
        <Progress id="progress" value="40" />
        <ActivityIndicator busy="true" />
        <Label id="long" textWrap="true" text="${'word '.repeat(60)}" />
        <Label id="short" text="word" />
        <Image src="${import.meta.dirname.replaceAll('\\', '/')}/../examples/hello-world/app/images/globe.png" id="image" horizontalAlignment="left" />
    </StackLayout>`, { name: 'Ada', on: true });
    const native = (id) => view.getViewById(id).desktop;
    assert.deepEqual(['field', 'switch', 'slider', 'progress'].map((id) => native(id).GetValue()), ['Ada', true, 150, 40]);
    assert.ok(size(view.getViewById('long'))[1] > 2 * size(view.getViewById('short'))[1]);
    assert.equal(size(view.getViewById('image'))[0], Math.round(96 / native('image').FromDIP(1)));
    native('field').SetValue('Grace');
    assert.equal(view.bindingContext.name, 'Grace');
});

test('ListView only has the visible rows', async () => {
    const items = Array.from({ length: 1000 }, (_, i) => `Item ${i}`);
    const view = await show('<ListView />', null);
    view.items = items;
    await wait();
    assert.ok(5 < view.children.length && 100 > view.children.length);
    view.scrollToIndex(500);
    await wait();
    const row = view.children.find(({ desktop }) => 500 === view.desktop.GetRowIndex(desktop));
    assert.equal(row.content.text, 'Item 500');
});

test('Frame goes to a page and back', async () => {
    const frame = new Frame();
    const create = (id) => () => Object.assign(new Page(), { id });
    Application.resetRootView({ create: () => frame });
    frame.navigate({ create: create('first') });
    frame.navigate({ create: create('second'), context: 12 });
    assert.deepEqual([frame.currentPage.id, frame.currentPage.navigationContext, frame.canGoBack()], ['second', 12, true]);
    frame.goBack();
    assert.deepEqual([frame.currentPage.id, frame.currentPage.desktop.IsShown(), frame.canGoBack()], ['first', true, false]);
});

test('confirm() returns the button', async () => {
    const answer = confirm({ title: 'Question', message: 'Continue?', okButtonText: 'Yes' });
    await wait();
    const dialog = Application.desktop.GetChildren().find((window) => window instanceof wx.wxDialog);
    const yes = dialog.GetChildren().find((window) => 'Yes' === window.GetLabel());
    wx.wxPostEvent(yes, wx.wxEVT_BUTTON);
    assert.equal(await answer, true);
});

test('An Image shows what Http downloads, while the window is open', async (context) => {
    const file = readFileSync(`${import.meta.dirname}/../examples/hello-world/app/images/globe.png`);
    const server = createServer((request, response) => response.end('/' === request.url ? file : 'text')).listen(0, '127.0.0.1');
    context.after(() => {
        server.close();
        server.closeAllConnections();
    });
    await once(server, 'listening');
    const url = `http://127.0.0.1:${server.address().port}/`;
    const view = await show('<StackLayout><Image horizontalAlignment="left" /></StackLayout>');
    const [image] = view.children;
    image.src = await Http.getImage(url);
    await wait();
    assert.ok(image.imageSource instanceof ImageSource);
    assert.equal(image.desktop.GetSize().width, 96);
    await assert.rejects(Http.getImage(`${url}text`));
});

test('An Image downloads its URL', async (context) => {
    const file = readFileSync(`${import.meta.dirname}/../examples/hello-world/app/images/globe.png`);
    const requests = [];
    const server = createServer((request, response) => {
        requests.push(request.url);
        if ('/slow' === request.url) setTimeout(() => response.end(file), 200);
        else response.end('/text' === request.url ? 'text' : file);
    }).listen(0, '127.0.0.1');
    context.after(() => {
        server.close();
        server.closeAllConnections();
    });
    const warn = context.mock.method(console, 'warn', () => {});
    await once(server, 'listening');
    const url = `http://127.0.0.1:${server.address().port}`;
    const view = await show(`<StackLayout>
        <Image src="{{ url }}" horizontalAlignment="left" /><Image src="{{ url }}" horizontalAlignment="left" />
    </StackLayout>`, { url: `${url}/a` });
    const [image, other] = view.children;
    const width = () => image.desktop.GetSize().width;
    await wait(200);
    assert.deepEqual([width(), other.desktop.GetSize().width, image.isLoading], [96, 96, false]);
    assert.deepEqual(requests, ['/a']);

    image.src = `${url}/slow`;
    await wait();
    assert.deepEqual([width(), image.isLoading], [0, true]);
    image.src = undefined;
    await wait(300);
    assert.deepEqual([width(), image.isLoading], [0, false]);

    image.src = `${url}/text`;
    await wait(150);
    assert.deepEqual([width(), image.isLoading, warn.mock.callCount()], [0, false, 1]);

    other.src = `${url}/slow?again`;
    view.removeChild(other);
    await wait(100);
    assert.equal(warn.mock.callCount(), 1);
});
