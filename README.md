# nativescript-wx

The UI of `@nativescript/core` for the desktop, written with [wx-node](../wx-node) (wxWidgets).

In a NativeScript project, Rollup replaces `@nativescript/core` with this library. The same TypeScript, XML and CSS
then give a desktop app. The iOS and Android builds do not change.

## Usage

```sh
npm install --save-dev nativescript-wx rollup rollup-plugin-copy \
    @rollup/plugin-alias @rollup/plugin-node-resolve @rollup/plugin-typescript
```

Then add a `rollup.config.mjs`, as in [examples/hello-world](examples/hello-world/rollup.config.mjs). What matters:

- `alias` points `@nativescript/core` to `nativescript-wx`, which stays `external`
- Each script of the app is an input, so that pages are found by their name
- The XML, CSS and images are copied next to the scripts

```json
"scripts": {
    "build": "rollup -c",
    "start": "node build/hello-world/app.js"
}
```

Node 22.17 or later is needed.

## What is available

- **Components**: `ActivityIndicator`, `Button`, `DatePicker`, `HtmlView`, `Image`, `Label`, `ListPicker`, `ListView`,
  `Placeholder`, `Progress`, `Repeater`, `SearchBar`, `SegmentedBar`, `Slider`, `Switch`, `TextField`, `TextView`,
  `TimePicker`, `WebView`, and `FormattedString` with `Span` in a `Label`
- **Layouts**: `AbsoluteLayout`, `ContentView`, `DockLayout`, `FlexboxLayout`, `GridLayout`, `LiquidGlass`,
  `LiquidGlassContainer`, `ProxyViewContainer`, `RootLayout`, `ScrollView`, `SplitView`, `StackLayout`, `WrapLayout`
- **Navigation**: `Frame`, `Page`, `ActionBar`, `ActionItem`, `NavigationButton`, `TabView`, `showModal`, `closeModal`
- **Dialogs**: `alert`, `confirm`, `prompt`, `login`, `action`
- **Data**: `Observable`, `ObservableArray`, `{{ }}` bindings
- **Others**: `Application`, `Builder`, `Device`, `isAndroid`, `isIOS`, `isDesktop`

A component which is not in this list gives an error when its page is loaded.

## Desktop variants

- `page.desktop.xml` and `page.desktop.css` are used instead of `page.xml` and `page.css`
- In XML, `<desktop>` and `desktop:text="..."` are for the desktop only. Those for `android` and `ios` are ignored
- `Application.windowOptions` gives the `title`, `width` and `height` of the window, before `Application.run()`

`Application.windowOptions`, `isDesktop` and the `desktop` property of a view, its wxWindow, do not exist on mobile.

## Limits

- Views placed over one another in a layout may hide each other. Use a `RootLayout` to open a view above the others: it
  works without the animations
- `LiquidGlass` has no effect. In a `SplitView`, `splitBehavior` is ignored, and `displayMode` only knows `secondaryOnly`
- Borders and radius are for layouts, not for native controls. `Label` has no padding
- No gradients, animations or transitions. A view is hidden if its `opacity` is 0, else opaque
- A binding follows the properties of its context, not those of the objects inside it. There are no converters
- `ListPicker` is a list, not a wheel. `TabView` has no icons, and loads all its tabs at once
- The `FormattedString` of a `Label` must be there when its page is loaded. In a `Button`, its styles are ignored
- The links of `HtmlView` do nothing: use `WebView` for real pages. On Linux, `WebView` depends on the build of wx-node
- CSS states such as `:highlighted` are ignored, and SCSS is not compiled
