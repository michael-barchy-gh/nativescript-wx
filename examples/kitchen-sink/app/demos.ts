import { isAndroid } from '@nativescript/core';

export interface Demo {
    title: string;
    text?: string;
    page?: string;
    isHeader?: boolean;
}

const groups: Record<string, [page: string, title: string, text: string][]> = {
    Components: [
        ['texts', 'Texts', 'Label, FormattedString, HtmlView'],
        ['controls', 'Controls', 'Button, Switch, Slider, Progress, SegmentedBar'],
        ['forms', 'Forms', 'TextField, TextView, keyboards, formats'],
        ['pickers', 'Pickers', 'DatePicker, TimePicker, ListPicker'],
        ['images', 'Images', 'Image, ImageSource, URL, base64'],
        ['web', 'Web', 'WebView'],
        ['platforms', 'Platforms', 'Attributes for the desktop, or for one system'],
    ],
    Layouts: [
        ['layouts', 'Layouts', 'Stack, Grid, Wrap, Dock, Absolute, Flexbox'],
        ['scroll', 'Scrolling', 'ScrollView, positions and events'],
        ['tabs', 'Tabs', 'TabView'],
        ...(isAndroid ? [] : ([['split', 'Columns', 'SplitView']] as [string, string, string][])),
        ['popups', 'Popups', 'RootLayout and its shade cover'],
    ],
    Lists: [
        ['list', 'List', 'ListView, templates, loadMoreItems'],
        ['repeater', 'Repeater', 'Repeater, with another layout'],
    ],
    Styles: [
        ['borders', 'Borders and backgrounds', 'Borders, gradients, images, shadows'],
        ['states', 'States and themes', ':highlighted, :disabled, addCss, light and dark'],
        ['animations', 'Animations', 'animate, Animation, @keyframes'],
    ],
    Interactions: [
        ['gestures', 'Gestures', 'tap, doubleTap, longPress, pan, swipe, touch'],
        ['navigation', 'Navigation', 'Frame, transitions, context'],
        ['dialogs', 'Dialogs', 'alert, confirm, prompt, login, action, showModal'],
    ],
    Data: [
        ['bindings', 'Bindings', 'Nested properties, converters, bind'],
        ['storage', 'Storage', 'ApplicationSettings, knownFolders, File'],
        ['network', 'Network', 'Http, Connectivity'],
        ['system', 'System', 'Device, Screen, Utils, Trace, events of the app'],
    ],
};

/** The demos whose title or text contains the query, below the title of their group. */
export function findDemos(query: string): Demo[] {
    const words = query.trim().toLowerCase();
    return Object.entries(groups).flatMap(([group, items]) => {
        const found = items.filter(([, title, text]) => `${title} ${text}`.toLowerCase().includes(words));
        return found.length ? [{ title: group, isHeader: true }, ...found.map(([page, title, text]) => ({ page, title, text }))] : [];
    });
}
