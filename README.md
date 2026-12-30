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
- **Gestures**: `tap`, `doubleTap`, `longPress`, `pan`, `swipe` and `touch`, with the mouse. In XML, or with
  `view.on(GestureTypes.pan, ...)`
- **Animations**: `view.animate()`, `Animation`, `CoreTypes.AnimationCurve`, and `@keyframes` with `animation` in CSS.
  They change `translate`, `scale`, `opacity`, `backgroundColor`, `width` and `height`, and also `color` in CSS
- **Data**: `Observable`, `ObservableArray`, `{{ }}` bindings
- **Network**: `Http`, with `request`, `getString`, `getJSON`, `getBinary`, `getFile` and `getImage`, whose `ImageSource` can
  be the `src` of an `Image`, as well as a URL
- **Files**: `knownFolders`, `Folder`, `File`, `path`
- **Settings**: `ApplicationSettings`, kept between two runs
- **Lengths**: `Length`, `PercentLength`, `FixedLength`
- **Utils**: `openUrl`, `openUrlAsync`, `openFile`, `copyToClipboard`, `debounce`, `throttle`, `layout`, `convertString`,
  `isEmoji`, `isDataURI`, `queueMacrotask`, `executeOnMainThread`, tests of types such as `isString`…
- **Others**: `Application`, `Builder`, `Color`, `Device`, `isAndroid`, `isIOS`, `isDesktop`

A component which is not in this list gives an error when its page is loaded.

## Desktop variants

- `page.desktop.xml` and `page.desktop.css` are used instead of `page.xml` and `page.css`
- In XML, `<desktop>` and `desktop:text="..."` are for the desktop only. Those for `android` and `ios` are ignored
- `Application.windowOptions` gives the `title`, `width` and `height` of the window, before `Application.run()`

`Application.windowOptions`, `isDesktop` and the `desktop` property of a view, its wxWindow, do not exist on mobile.

## Lengths

The same units as on mobile, in XML, CSS and JS:

| Length | Meaning |
| --- | --- |
| `100`, `100dip` | DIPs: the size follows the scale of the screen |
| `100px`, `{ value: 100, unit: 'px' }` | Pixels of the screen: smaller than 100 DIPs if its scale is above 100% |
| `2rem` | 32 DIPs, unless `Length.setRootFontSize()` changes the 16 DIPs of a `rem` |
| `50%`, `{ value: 0.5, unit: '%' }` | A part of the room given by the layout: for a size, `minWidth`, `maxWidth` or a margin, not for a padding |

`Length.toDevicePixels()` needs the window of the app: call it after `Application.run()`. A wrong length is an error in
XML and JS. In CSS, it is ignored with a warning, like any wrong value.

## Settings

`ApplicationSettings` keeps its values in `.app-name/settings.json`, in the home folder of the user. `app-name` is the name of
the folder of the built app, as in `build/app-name/`: two apps with the same name share their settings.

They are not encrypted: do not keep passwords there.

## Files

| Folder | Place |
| --- | --- |
| `knownFolders.documents()`, `externalDocuments()` | `.app-name/documents`, in the home folder of the user |
| `knownFolders.temp()` | `.app-name/temp`, in the home folder of the user. Nothing empties it |
| `knownFolders.currentApp()` | The folder of the built app |

They are created when they are asked for. `knownFolders.ios` and `File.android` do not exist.

- Paths have the separator of the platform, `\` on Windows: use `path.join()` and `path.separator`
- `read()` gives a `Uint8Array`. The names of encodings are those of Node, such as `utf8` or `latin1`
- A function such as `readTextSync()` throws its errors if it is not given an `onError`. On mobile, they are lost

## Http

The requests are sent by the `fetch` of Node. As on mobile, an answer such as 404 is not an error: read its `statusCode`.

`getFile(url)` writes in `knownFolders.documents()`, unless it is given a path.

## Utils

- `openUrl()` returns false for a text which is not an address, and for a file: use `openFile()`
- `GC()` only works if Node runs with `--expose-gc`. `dismissSoftInput()` and `dismissKeyboard()` do nothing
- `Utils.android` and `Utils.ios` do not exist, nor what is internal to NativeScript, such as `getModuleName()`
- On Linux, the clipboard may need `xsel` or `wl-clipboard`

## Limits

- Views placed over one another in a layout may hide each other. Use a `RootLayout` to open a view above the others: it
  works without the animations
- `LiquidGlass` has no effect. In a `SplitView`, `splitBehavior` is ignored, and `displayMode` only knows `secondaryOnly`
- Borders and radius are for layouts, not for native controls. `Label` has no padding
- No gradients, and no transitions between pages
- `rotate` has a value but shows nothing. `scale` changes the size of a view, not the one of its text. `opacity` mixes the
  colours of a view with the one behind: it has no effect on images, nor on the native part of controls
- A view has one CSS animation at a time
- No `pinch` or `rotation`. A `pan` or a `swipe` ends when the mouse leaves the window. A tap waits for 300 ms if there is
  also a `doubleTap`, except on a `Button`. `isUserInteractionEnabled` only stops gestures: use `isEnabled` for controls
- A binding follows the properties of its context, not those of the objects inside it. There are no converters
- `ListPicker` is a list, not a wheel. `TabView` has no icons, and loads all its tabs at once
- The `FormattedString` of a `Label` must be there when its page is loaded. In a `Button`, its styles are ignored
- The links of `HtmlView` do nothing: use `WebView` for real pages. On Linux, `WebView` depends on the build of wx-node
- An SVG image must be a file of the app, not a URL. The last 100 images downloaded stay in memory, not on the disk
- CSS states such as `:highlighted` are ignored, and SCSS is not compiled
