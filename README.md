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

[examples/kitchen-sink](examples/kitchen-sink) shows all the features: run `npm install`, `npm run build` and `npm start` there.

Node 22.17 or later is needed.

## Examples

Each example is a complete NativeScript app with its own Rollup configuration. Run it with `npm install`,
`npm run build`, then `npm start`.

| Example | What it shows | Windows | macOS | Linux |
| --- | --- | --- | --- | --- |
| [hello-world](examples/hello-world) | A page with a binding, a `TextField` and `Button`, a `ListView` and navigation | <img src="screenshots/windows/hello-world.png" alt="hello-world on Windows" width="200"> | <img src="screenshots/macos/hello-world.png" alt="hello-world on macOS" width="200"> | <img src="screenshots/linux/hello-world.png" alt="hello-world on Linux" width="200"> |
| [clock](examples/clock) | A live clock with second-aligned timers, a hidden `ActionBar` on the desktop, and a small window | <img src="screenshots/windows/clock.png" alt="clock on Windows" width="160"> | <img src="screenshots/macos/clock.png" alt="clock on macOS" width="160"> | <img src="screenshots/linux/clock.png" alt="clock on Linux" width="160"> |
| [calculator](examples/calculator) | A keypad with a model, dynamic desktop/mobile sizing, rounded buttons and a copy feedback | <img src="screenshots/windows/calculator.png" alt="calculator on Windows" width="160"> | <img src="screenshots/macos/calculator.png" alt="calculator on macOS" width="160"> | <img src="screenshots/linux/calculator.png" alt="calculator on Linux" width="160"> |
| [kitchen-sink](examples/kitchen-sink) | Every feature, searchable, with a `RootLayout`, desktop-only views and lifecycle logs | <img src="screenshots/windows/kitchen-sink.png" alt="kitchen-sink on Windows" width="200"> | <img src="screenshots/macos/kitchen-sink.png" alt="kitchen-sink on macOS" width="200"> | <img src="screenshots/linux/kitchen-sink.png" alt="kitchen-sink on Linux" width="200"> |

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
- **Data**: `Observable`, `ObservableArray`, `fromObject`, `fromObjectRecursive`, `{{ }}` bindings, `view.bind()`
- **Styles**: CSS files, `addCss()` of a view and of `Application`, states such as `:highlighted`
- **Network**: `Http`, with `request`, `getString`, `getJSON`, `getBinary`, `getFile` and `getImage`, whose `ImageSource` can
  be the `src` of an `Image`, as well as a URL
- **Files**: `knownFolders`, `Folder`, `File`, `path`
- **Connection**: `Connectivity`, with `getConnectionType()` and `startMonitoring()`
- **Settings**: `ApplicationSettings`, kept between two runs
- **Lengths**: `Length`, `PercentLength`, `FixedLength`
- **Utils**: `openUrl`, `openUrlAsync`, `openFile`, `copyToClipboard`, `debounce`, `throttle`, `layout`, `convertString`,
  `isEmoji`, `isDataURI`, `queueMacrotask`, `executeOnMainThread`, tests of types such as `isString`…
- **Others**: `Application`, `Builder`, `Color`, `Device`, `Screen`, `Trace`, `isAndroid`, `isIOS`, `isApple`, `isDesktop`

A component which is not in this list gives an error when its page is loaded.

## Desktop variants

- `app.desktop.css` is read after `app.css`, then `app.windows.css`, `app.macos.css` or `app.linux.css`: their styles are
  added, and the last ones win. It is the same for the CSS of a page. The other files have no version for a platform
- In XML, `desktop:text="..."` is for the desktop only, and `windows:text`, `macos:text` or `linux:text` for one system. The
  most precise one wins, in any order. The mobile versions ignore them
- For a view which is only on the desktop, write `visibility="collapse" desktop:visibility="visible"`. There is no `<desktop>`
  element: NativeScript would look for a component with this name. `<android>` and `<ios>` are ignored here
- In `app.css`, `Frame { --window-title-bar: hide; }` removes the title bar. The window is then dragged by its views, except
  those with a `pan`, `swipe` or `touch` listener. `--window-draggable` sets it to `true` or `false`
- `Application.windowOptions` gives the `title`, `width` and `height` of the window, before `Application.run()`

`Application.windowOptions`, `isDesktop` and the `desktop` property of a view, its wxWindow, do not exist on mobile.

## Bindings

| In XML | Meaning |
| --- | --- |
| `{{ user.name }}`, `{{ count + 1 }}` | Follows `count`, `user` and its `name`, if they belong to an `Observable` |
| `{{ date \| format('short') }}` | A converter of the context, or of `Application.setResources({ format })` |
| `{{ name, name \| upper }}` | The property that the user changes, then what is shown. A third value, `false`, keeps the property unchanged |
| `{{ $value }}`, `{{ $parent.title }}`, `{{ $parents['ListView'].title }}` | The context itself, or the one of a view around |

- A converter is a function, or `{ toView, toModel }`. What the user enters is only kept if there is a `toModel`
- A converter applies to the whole expression: `{{ (a | upper) + b }}` does not work
- `user.name` is undefined if there is no `user`. Other errors are written in the console by `Trace`
- In JS: `view.bind({ sourceProperty: 'name', targetProperty: 'text', twoWay: true }, source)`

## CSS states

`:highlighted` (or `:pressed`, `:active`), `:disabled`, `:focus` for text fields, and `:checked` for a `Switch`. For your own
states, use `view.addPseudoClass('loading')` and `view.deletePseudoClass('loading')`.

## Theme

`Application.systemAppearance()` is `light` or `dark`, and the pages have the class `ns-light` or `ns-dark`.
`@media (prefers-color-scheme: dark)` works too.

This is the theme of the native controls. On Windows, wxWidgets keeps them light, even if the system is dark.
`Application.setSystemAppearance('dark')` changes the styles of the app, not these controls.

## Life of the app

`suspend` and `background` are sent when the window is minimized, and before `exit`. `foreground` and `resume` are sent when
it opens and when it is restored.

## Texts

- `text-transform`, for `Label` and `Button`. `white-space: normal` wraps a `Label`, like `textWrap`
- `letterSpacing`, `lineHeight`, `maxLines`, `padding`, borders and radius, for a `Label`: one of them must be there when its page
  is loaded, so that the `Label` is painted by the library
- `keyboardType` refuses the other characters if it is `integer` or `number`, and has no effect otherwise
- `setSelection()` can only select the whole text, or move to its end. `placeholderColor` has no effect

## Backgrounds and shadows

- `linear-gradient()` and `url()`, in `background` or `background-image`, with `background-size`, `background-position` and
  `background-repeat`: for layouts and `Label`. Only one image, whose corners are not cut by `border-radius`
- `box-shadow`, for any view inside a layout, which must leave room for it. No `inset`. The blur is an approximation
- `text-shadow`, for a `Label`, without blur
- What is behind a layout or a `Label` without a background is seen through it. Native controls, `Image` and `ListView` have a
  single colour instead: the one in the middle of the gradient

## Transitions

```js
frame.navigate({ moduleName: 'pages/detail', transition: { name: 'slide', duration: 300, curve: 'easeOut' } });
```

- `slide` or `slideLeft`, `slideRight`, `slideTop`, `slideBottom` and `fade`. The others have no effect
- Without a `transition`, for the entry or for the `Frame`, the page is replaced at once. `goBack()` plays it the other way
- `fade` goes through the colour of the new page. On Linux, it depends on the window manager

## Accessibility

`accessibilityLabel` is read for layouts, `Image`, and a `Label` having a border, a padding or another property of the list above.
The native controls tell their own text, which it cannot replace. The other `accessibility` properties have no effect.

## Images

`ImageSource` reads files, bytes, base64 and URLs. `fromFileSync()` returns null if there is no image.
`saveToFile()` and `toBase64String()` need the format of the original image: a PNG cannot be saved as a JPEG.

## Connection

`getConnectionType()` comes from the networks of the computer and their names. It does not tell whether the Internet answers.
On macOS, Wi-Fi is seen as `ethernet`.

## Screen

`Screen.mainScreen` gives the size of the window of the app, which takes the place of the screen of a phone. It needs this
window: read it after `Application.run()`.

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
- Borders and radius are for layouts and `Label`, not for native controls. Each side and corner can have its own, but borders of
  several colours have no radius
- `rotate` has a value but shows nothing. `scale` changes the size of a view, not the one of its text. `opacity` mixes the
  colours of a view with the one behind: it has no effect on images, nor on the native part of controls
- A view has one CSS animation at a time
- No `pinch` or `rotation`. On a native control, such as a `Button`, a `pan` is cancelled when the mouse leaves
  the window. A tap waits for 300 ms if there is also a `doubleTap`, except on a `Button`. `isUserInteractionEnabled` only stops gestures: use `isEnabled` for controls
- `ListPicker` is a list, not a wheel. `TabView` has no icons, and loads all its tabs at once
- The `FormattedString` of a `Label` must be there when its page is loaded. In a `Button`, its styles are ignored
- The links of `HtmlView` do nothing: use `WebView` for real pages. On Linux, `WebView` depends on the build of wx-node
- An SVG image must be a file of the app, not a URL. The last 100 images downloaded stay in memory, not on the disk
- SCSS is not compiled. CSS selectors such as `::before` are ignored
- A `ScrollView` moves by steps of 10 pixels, without animation: `scrollToVerticalOffset(105, true)` goes to the nearest step
  at once
