# nativescript-wx

Use wx-node (project @ ../wx-node) to implement @nativescript-core using wxWidgets to "build" a desktop version of the SAME mobile code

Concept : build a nativescript app (.ts/.js, xml, css), using rollup and plugins (e.g. ts, node, alias)
iOS and Android builds work normally, the desktop version is "build" in build/app-name/ using npm run build
and can be "run" using npm run start (node build/app-name/index.js or app.js)

Use same rules as ../wx-node

DO NOT TOUCH ../wx-node project !

## Principles

- This is a plain library, not a Rollup plugin and not a command: apps replace `@nativescript/core` with an alias
- Only the UI of NativeScript, written directly with wx-node. No code of `@nativescript/core` is copied or patched
- Add a component when an app needs it, with as little code as possible

## Structure

| File | Role |
| --- | --- |
| `src/index.js` | What replaces `@nativescript/core`. XML elements are looked up here |
| `src/application.js` | The window of the app |
| `src/builder.js`, `src/binding.js` | XML to views, `{{ }}` expressions |
| `src/css.js` | Style sheets: css-tree parses, css-select matches |
| `src/files.js` | Reads the pages from the folder of the built app |
| `src/ui/view.js` | Base of the components: properties, styles, layout |
| `src/ui/property.js` | `defineProperties()`: own value, else style, else parent, else default |
| `src/ui/*.js` | The components |
| `examples/hello-world` | A NativeScript app, with its Rollup configuration |

Layouts are computed in JS, in pixels: `measureContent()` gives the size a view wants, `placeContent()` places its
children. The wxWindow of a view is created by `createNative()` when the view is attached to its parent.

## Mapping

| NativeScript | wxWidgets |
| --- | --- |
| Layouts, `Page`, `Frame`, `ActionBar` | wxPanel |
| `ScrollView` | wxScrolledWindow |
| `ListView` | wxRecycledList |
| `Label`, `Button`, `Image` | wxStaticText, wxButton, wxStaticBitmap |
| `TextField`, `TextView` | wxTextCtrl |
| `Switch`, `Slider`, `Progress`, `ActivityIndicator` | wxCheckBox, wxSlider, wxGauge, wxActivityIndicator |
| `TabView`, `SegmentedBar` | wxNotebook, a row of wxToggleButton |
| `ListPicker`, `SearchBar` | wxListBox, wxSearchCtrl |
| `DatePicker`, `TimePicker` | wxDatePickerCtrl, wxTimePickerCtrl |
| `HtmlView`, `WebView` | wxHtmlWindow, wxWebView |
| `FormattedString` in a `Label` | wxPanel painted in JS: `SetLabelMarkup` does not wrap lines |
| Dialogs, modal pages | wxDialog, `ShowModalAsync` |

## Status

Tested on Windows only. The iOS and Android builds of the example have not been tried.

Not done: `RootLayout`, `SplitView`, `Placeholder`, `ProxyViewContainer`, `LiquidGlass`, gradients, animations,
gestures other than `tap`.

## Commands

- `npm test`: opens windows for a few seconds
- In `examples/hello-world`: `npm run build`, then `npm start`
