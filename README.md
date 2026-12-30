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

- **Components**: `ActivityIndicator`, `Button`, `Image`, `Label`, `ListView`, `Progress`, `Slider`, `Switch`,
  `TextField`, `TextView`
- **Layouts**: `AbsoluteLayout`, `ContentView`, `GridLayout`, `ScrollView`, `StackLayout`, `WrapLayout`
- **Navigation**: `Frame`, `Page`, `ActionBar`, `ActionItem`, `NavigationButton`
- **Dialogs**: `alert`, `confirm`, `prompt`, `action`
- **Data**: `Observable`, `ObservableArray`, `{{ }}` bindings
- **Others**: `Application`, `Builder`, `Device`, `isAndroid`, `isIOS`, `isDesktop`

A component which is not in this list gives an error when its page is loaded.

## Desktop variants

- `page.desktop.xml` and `page.desktop.css` are used instead of `page.xml` and `page.css`
- In XML, `<desktop>` and `desktop:text="..."` are for the desktop only. Those for `android` and `ios` are ignored
- `Application.windowOptions` gives the `title`, `width` and `height` of the window, before `Application.run()`

`Application.windowOptions`, `isDesktop` and the `desktop` property of a view, its wxWindow, do not exist on mobile.

## Limits

- The rows of a `ListView` all have the height of the first one, or `rowHeight`
- Borders and radius are for layouts, not for native controls. `Label` has no padding
- No gradients, animations, transitions or modal pages. A view is hidden if its `opacity` is 0, else opaque
- A binding follows the properties of its context, not those of the objects inside it. There are no converters
- CSS states such as `:highlighted` are ignored, and SCSS is not compiled
