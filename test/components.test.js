import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import wx from 'wx-node';
import { Application, Builder, getRootLayoutById, Length, login, ObservableArray, PercentLength, Utils } from '../src/index.js';
import { parseCss } from '../src/css.js';

const wait = (delay = 50) => new Promise((resolve) => setTimeout(resolve, delay));
const size = (view) => Object.values(view.getActualSize()).map(Math.round);
const position = (view) => Object.values(view.desktop.GetPosition()).map((value) => Math.round(value / view.toPixels(1)));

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

test('DockLayout', async () => {
    const view = await show(`<DockLayout>
        <Label dock="top" height="50" /><Label dock="left" width="80" />
        <Label dock="bottom" height="30" /><Label dock="right" width="20" /><Label />
    </DockLayout>`);
    assert.deepEqual(view.children.map(size), [[400, 50], [80, 550], [320, 30], [20, 520], [300, 520]]);
    assert.deepEqual(view.children.map(position), [[0, 0], [0, 50], [80, 570], [380, 50], [80, 50]]);
});

test('FlexboxLayout', async () => {
    const child = (attributes = '') => `<Label width="100" height="20" ${attributes} />`;
    const place = async (attributes, children) => {
        const view = await show(`<FlexboxLayout ${attributes}>${children.join('')}</FlexboxLayout>`);
        return view.children.map((item) => [...position(item), ...size(item)]);
    };
    assert.deepEqual(await place('justifyContent="space-between" alignItems="center"', [child(), child()]), [
        [0, 290, 100, 20],
        [300, 290, 100, 20],
    ]);
    assert.deepEqual(await place('flexDirection="column" justifyContent="flex-end"', [child(), child()]), [
        [0, 560, 100, 20],
        [0, 580, 100, 20],
    ]);
    assert.deepEqual(await place('flexWrap="wrap" height="80"', Array(5).fill(child())).then((all) => all[4].slice(0, 2)), [0, 40]);
    const grown = await show('<FlexboxLayout><Label /><Label flexGrow="1" /></FlexboxLayout>');
    assert.equal(size(grown.children[0])[0] + size(grown.children[1])[0], 400);
});

test('TabView', async () => {
    const changes = [];
    const view = await show(
        `<TabView selectedIndex="{{ tab }}"><TabView.items>
            <TabViewItem title="First"><Label id="one" text="One" /></TabViewItem>
            <TabViewItem title="{{ title }}"><Label id="two" text="Two" /></TabViewItem>
        </TabView.items></TabView>`,
        { tab: 1, title: 'Second' },
    );
    view.on('selectedIndexChanged', ({ oldIndex, newIndex }) => changes.push([oldIndex, newIndex]));
    assert.deepEqual([view.desktop.GetSelection(), view.desktop.GetPageText(1)], [1, 'Second']);
    assert.ok(300 < size(view.getViewById('two'))[0]);
    view.desktop.SetSelection(0);
    await wait();
    assert.deepEqual([view.selectedIndex, view.bindingContext.tab, changes], [0, 0, [[1, 0]]]);
    assert.ok(300 < size(view.getViewById('one'))[0]);
    view.removeChild(view.children[1]);
    assert.equal(view.desktop.GetPageCount(), 1);
});

test('SegmentedBar', async () => {
    const view = await show(`<StackLayout><SegmentedBar id="bar" selectedIndex="1"><SegmentedBar.items>
        <SegmentedBarItem title="One" /><SegmentedBarItem title="Two" /></SegmentedBar.items></SegmentedBar></StackLayout>`);
    const bar = view.getViewById('bar');
    const values = () => bar.items.map((item) => item.desktop.GetValue());
    assert.deepEqual(values(), [false, true]);
    wx.wxPostEvent(bar.items[0].desktop, wx.wxEVT_TOGGLEBUTTON);
    await wait();
    assert.deepEqual([bar.selectedIndex, values()], [0, [true, false]]);
    assert.deepEqual(bar.items.map((item) => size(item)[0]), [200, 200]);
});

test('Pickers', async () => {
    const cities = new ObservableArray([{ id: 1, name: 'Mons' }, { id: 2, name: 'Namur' }]);
    const view = await show(
        `<StackLayout>
            <ListPicker id="city" items="{{ cities }}" textField="name" valueField="id" selectedIndex="1" />
            <DatePicker id="date" year="2026" month="2" day="3" />
            <TimePicker id="time" hour="9" minute="30" />
            <SearchBar id="search" text="{{ query }}" hint="Search" />
        </StackLayout>`,
        { cities, query: 'abc' },
    );
    const [city, date, time, search] = ['city', 'date', 'time', 'search'].map((id) => view.getViewById(id));
    assert.deepEqual([city.desktop.GetStringSelection(), city.selectedValue], ['Namur', 2]);
    cities.push({ id: 3, name: 'Liège' });
    await wait();
    assert.deepEqual(city.desktop.GetStrings(), ['Mons', 'Namur', 'Liège']);
    assert.deepEqual(date.desktop.GetValue(), new Date(2026, 1, 3));
    assert.deepEqual(time.desktop.GetTime().slice(0, 2), [9, 30]);
    search.desktop.SetValue('def');
    assert.equal(view.bindingContext.query, 'def');
});

test('Repeater', async () => {
    const items = new ObservableArray(['a', 'b']);
    const view = await show('<Repeater items="{{ items }}"><Repeater.itemsLayout><WrapLayout /></Repeater.itemsLayout></Repeater>', { items });
    items.push('c');
    await wait();
    assert.deepEqual(view.itemsLayout.children.map(({ text }) => text), ['a', 'b', 'c']);
    assert.equal(view.itemsLayout.constructor.name, 'WrapLayout');
});

test('FormattedString', async () => {
    const view = await show(
        `<StackLayout>
            <Label id="long" textWrap="true"><FormattedString><Span text="{{ name }}" fontWeight="bold" /><Span text="${' word'.repeat(100)}" /></FormattedString></Label>
            <Label id="short"><FormattedString><Span text="word" /></FormattedString></Label>
            <Button id="button"><FormattedString><Span text="a" /><Span text="b" /></FormattedString></Button>
        </StackLayout>`,
        { name: 'Ada' },
    );
    const [long, short, button] = ['long', 'short', 'button'].map((id) => view.getViewById(id));
    assert.match(`${long.formattedText}`, /^Ada word/);
    assert.ok(size(long)[1] >= 3 * size(short)[1]);
    assert.equal(button.desktop.GetLabel(), 'ab');
});

test('HtmlView', async () => {
    const view = await show(`<StackLayout><HtmlView id="html" /></StackLayout>`);
    const html = view.getViewById('html');
    html.html = '<h1>Title</h1><p>Text</p>';
    await wait();
    assert.match(html.desktop.ToText(), /Title\s+Text/);
    assert.ok(40 < size(html)[1] && 300 > size(html)[1]);
});

test('WebView', { skip: !wx.native.wxWebView_new && 'built without wxWebView', timeout: 25000 }, async () => {
    const view = await show('<WebView />');
    const loaded = new Promise((resolve) => view.on('loadFinished', resolve));
    view.src = '<p id="p">Hello</p>';
    assert.equal((await loaded).error, undefined);
    assert.equal(await view.desktop.RunScriptAsync('document.getElementById("p").textContent'), 'Hello');
});

test('Modal pages', async () => {
    const view = await show('<StackLayout><Label /></StackLayout>');
    const events = [];
    const modal = Builder.parse('<Page><StackLayout><Button id="close" text="Close" /></StackLayout></Page>');
    modal.on('shownModally', ({ context }) => events.push(context));
    view.showModal(modal, { context: 'in', closeCallback: (result) => events.push(result) });
    await wait();
    assert.equal(Application.modals.length, 1);
    assert.ok(0 < size(modal.getViewById('close'))[1]);
    modal.getViewById('close').closeModal('out');
    await wait();
    assert.deepEqual([events, Application.modals.length, Application.desktop.IsEnabled()], [['in', 'out'], 0, true]);
});

test('login() returns the texts', async () => {
    const answer = login({ message: 'Who?', userName: 'ada', password: 'x', okButtonText: 'Go' });
    await wait();
    const dialog = Application.desktop.GetChildren().find((window) => window instanceof wx.wxDialog);
    wx.wxPostEvent(dialog.GetChildren().find((window) => 'Go' === window.GetLabel()), wx.wxEVT_BUTTON);
    assert.deepEqual(await answer, { result: true, userName: 'ada', password: 'x' });
});

test('ListView with rows of different heights and templates', async () => {
    const items = Array.from({ length: 200 }, (_, i) => ({ isHeader: 0 === i % 10, text: 'word '.repeat(1 + (i % 7) * 12) }));
    const view = await show(
        `<ListView items="{{ items }}" itemTemplateSelector="isHeader ? 'header' : 'row'"><ListView.itemTemplates>
            <template key="header"><Label text="Header" fontSize="24" /></template>
            <template key="row"><StackLayout><Label text="{{ text }}" textWrap="true" margin="4" /></StackLayout></template>
        </ListView.itemTemplates></ListView>`,
        { items },
    );
    const height = (index) => view.desktop.GetRow(index).GetSize().height;
    assert.equal(view.desktop.GetRow(0).GetLabel(), 'Header');
    assert.ok(height(1) < height(3) && height(3) < height(5));
    let count = 0;
    view.on('loadMoreItems', () => count++);
    view.scrollToIndex(199);
    await wait();
    assert.equal(count, 1);
});

test('ProxyViewContainer and Placeholder', async () => {
    const view = Builder.parse(
        `<StackLayout><ProxyViewContainer id="proxy"><Label height="20" /><Label height="30" /></ProxyViewContainer>
        <Placeholder id="custom" creatingView="onCreate" height="40" /></StackLayout>`,
        { onCreate: (args) => (args.view = new wx.wxCheckBox(args.context, wx.wxID_ANY, 'Mine')) },
    );
    Application.resetRootView({ create: () => view });
    const proxy = view.getViewById('proxy');
    proxy.addChild(Builder.parse('<Label height="50" />'));
    await wait();
    assert.deepEqual(proxy.children.map((child) => position(child)[1]), [0, 20, 50]);
    const custom = view.getViewById('custom');
    assert.deepEqual([custom.desktop.GetLabel(), position(custom)[1]], ['Mine', 100]);
});

test('RootLayout', async () => {
    const view = await show('<RootLayout id="root" rows="*, *"><Label text="Below" /></RootLayout>');
    const popup = () => Builder.parse('<StackLayout width="100" height="100" />');
    const [first, second] = [popup(), popup()];
    assert.equal(getRootLayoutById('root'), view);
    await view.open(first, { shadeCover: { color: 'black', opacity: 0.5 } });
    await view.open(second);
    await wait();
    assert.equal(view.getShadeCover().backgroundColor, 'black');
    assert.deepEqual([size(view.getShadeCover()), size(first)], [[400, 600], [100, 100]]);
    const origin = view.desktop.ClientToScreen([0, 0]);
    const place = first.desktop.ClientToScreen([0, 0]);
    assert.deepEqual([place.x - origin.x, place.y - origin.y].map((value) => Math.round(value / view.toPixels(1))), [150, 250]);
    await view.bringToFront(first);
    assert.equal(view.topmost(), first);
    await assert.rejects(view.open(first), /already/);
    await view.closeAll();
    assert.deepEqual([view.topmost(), view.getShadeCover(), view.children.length], [null, null, 1]);
});

test('SplitView', async () => {
    const view = await show(`<SplitView preferredPrimaryColumnWidthFraction="0.25" preferredInspectorColumnWidthFraction="0.2">
        <StackLayout id="a" /><StackLayout id="b"><Label id="label" /></StackLayout><StackLayout id="c" splitRole="inspector" />
    </SplitView>`);
    const [a, b, c] = ['a', 'b', 'c'].map((id) => view.getViewById(id));
    assert.deepEqual([size(a)[0], size(c)[0]].map((width) => Math.round(width / 10)), [10, 8]);
    assert.equal(size(view.getViewById('label'))[0], size(b)[0]);
    view.hidePrimary();
    await wait();
    assert.deepEqual([a.desktop.IsShown(), 300 < size(b)[0]], [false, true]);
    view.showPrimary();
    await wait();
    assert.ok(a.desktop.IsShown() && 100 === size(a)[0]);
});

test('Lengths have units', async (context) => {
    const warn = context.mock.method(console, 'warn', () => {});
    const view = await show(`<StackLayout>
        <Label width="50px" height="2rem" /><Label id="margin" height="10" margin="0 25%" />
        <Label id="object" height="10" /><Label id="css" class="wrong" height="10" />
    </StackLayout>`);
    const [pixels, margin, object, css] = view.children;
    const { width } = pixels.desktop.GetSize();
    assert.deepEqual([width, size(pixels)[1], size(margin)[0]], [50, 32, 200]);
    assert.equal(Length.toDevicePixels(100), Math.round(object.toPixels(100)));
    assert.deepEqual([Length.toDevicePixels('auto', 7), PercentLength.toDevicePixels(PercentLength.parse('50%'), 0, 300)], [7, 150]);
    object.width = PercentLength.parse('50%');
    margin.margin = 0;
    margin.marginLeft = { value: 30, unit: 'px' };
    await wait();
    assert.equal(object.desktop.GetSize().width, Math.round(object.toPixels(200)));
    assert.equal(margin.desktop.GetPosition().x, 30);
    assert.throws(() => (object.width = 'wide'), /Invalid length/);
    view.cssRules = parseCss('.wrong { width: wide; margin: 5 5 5 wide; height: 20px; font-size: 2rem; }');
    view.updateStyles();
    assert.deepEqual([warn.mock.callCount(), css.width, css.fontSize], [2, undefined, 32]);
});

test('maxWidth and maxHeight limit a view', async () => {
    const view = await show(`<StackLayout>
        <Label height="10" maxWidth="50%" /><Label height="10" width="300" maxWidth="100" horizontalAlignment="left" marginLeft="20" />
        <Label height="10" width="300" maxWidth="40%" /><Label height="80" maxHeight="30" />
        <Label id="long" maxWidth="100" textWrap="true" text="${'word '.repeat(30)}" />
        <Label height="10" minWidth="120" maxWidth="50" /><Label height="10" maxWidth="900" />
    </StackLayout>`);
    const [half, left, fixed, low, long, both, wide] = view.children;
    assert.deepEqual([size(half), position(half)[0]], [[200, 10], 100]);
    assert.deepEqual([size(left)[0], position(left)[0]], [100, 20]);
    assert.deepEqual([fixed, both, wide].map((label) => size(label)[0]), [160, 120, 400]);
    assert.equal(size(low)[1], 30);
    assert.ok(100 === size(long)[0] && 100 < size(long)[1]);
});

test('Utils.layout uses the scale of the window', () => {
    const { layout } = Utils;
    assert.equal(layout.toDevicePixels(100), Application.desktop.FromDIP(1000) / 10);
    assert.equal(layout.toDeviceIndependentPixels(layout.toDevicePixels(30)), 30);
});
