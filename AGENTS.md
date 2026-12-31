# nativescript-wx

The UI of `@nativescript/core` for the desktop, written with [wx-node](../wx-node) (wxWidgets).

## Goal

Build a desktop version of a NativeScript app from the SAME code (TypeScript or JavaScript, XML, CSS) as its mobile
version. The iOS and Android builds work as usual. For the desktop, the app has its own Rollup configuration, made of
common plugins (typescript, node-resolve, alias, copy):

- `npm run build` writes the desktop version in `build/app-name/`
- `npm run start` runs it with Node: `node build/app-name/app.js`

## Principles

- This is a plain library, added to the dependencies of an app. It is not a Rollup plugin, has no command and no build
  step: an alias replaces `@nativescript/core` with `nativescript-wx`
- Only the UI of NativeScript, `ApplicationSettings`, `Http`, `knownFolders` and `Utils`, with the same names of classes, properties and events. No code of `@nativescript/core` is
  copied or patched
- As little code as possible: rely on wxWidgets, and leave out what an app rarely needs
- A wrong call from JS throws an error. It must never crash the process or show a wxWidgets assertion

## Autonomy

- NEVER change `../wx-node`: if something is missing there, say so
- Don't commit or push anything
- Don't revert without asking
- Don't start anything without asking

## Syntax

The same rules as wx-node:

- Single quotes when possible
- 4 space indentation
- Yoda conditions: `0 === count`, `null === window`
- No comments in code, except to describe a function or its parameters
- Try to limit files to 400 to 600 lines

## Documentation

- Update this file and README.md in the same change as the code: mapping, status, commands
- README.md is for the users of the library, this file is for those who work on it

## Commands

| Command | Effect |
| --- | --- |
| `npm test` | Opens windows for a few seconds, so it needs a display |
| `npm run build` in `examples/hello-world` | Builds the desktop version of the example |
| `npm start` in `examples/hello-world` | Runs it |
| The same in `examples/kitchen-sink` | The example with all the features |
| `npm run screenshots` | Makes the pictures of the README again, for the current platform. Add names, such as `-- clock`, to only make these. Build the examples first, and do not type meanwhile: the windows take the focus. First run `npm install --no-save --ignore-scripts node-screenshots`: it is not in `package.json`, as it is only used here. macOS asks to allow screen recording. On Linux, the pictures have no title bar, and were made in an Ubuntu 22.04 container with Xvfb and `metacity` |

## Structure

| File | Content |
| --- | --- |
| `src/index.js` | What replaces `@nativescript/core`. The elements of the XML files are looked up here |
| `src/application.js` | The window of the app, and the open modal pages |
| `src/files.js` | Reads the pages, styles and scripts in the folder of the built app |
| `src/builder.js` | XML to views, with the attributes for this system: `desktop:text`, `windows:text`… |
| `src/binding.js` | `{{ }}` expressions, their converters, and the objects that they follow |
| `src/trace.js` | Trace |
| `src/css.js` | Style sheets: css-tree parses them, css-select finds the views. States, such as `:disabled`, are tested here |
| `src/observable.js`, `src/dialogs.js`, `src/device.js` | Observable and ObservableArray, dialogs, Device and Screen |
| `src/ui/view.js` | View, the base of the components: tree, properties, styles, layout |
| `src/ui/view-methods.js` | Methods of View for the apps: locations, `addCss()`, `bind()` |
| `src/ui/box.js` | Paints the box of a view: background, borders, shadows of its children, and what is seen behind |
| `src/ui/background.js` | Gradients, background images and shadows |
| `src/ui/borders.js` | Properties and shapes of the borders |
| `src/ui/transition.js` | Transitions between the pages of a Frame |
| `src/ui/text-flow.js` | Words and lines of a painted `Label` |
| `src/ui/image-source.js` | ImageSource |
| `src/ui/property.js` | `defineProperties()` |
| `src/ui/items.js` | The `items` of lists and pickers, and their changes |
| `src/settings.js` | ApplicationSettings, in `~/.app-name/settings.json` |
| `src/file-system.js` | File, Folder, knownFolders and path, for the app. `src/files.js` is for the library |
| `src/utils.js` | Utils: `open` opens the addresses and files, `clipboardy` copies. They are loaded when they are needed: `clipboardy` takes 0.3 s |
| `src/connectivity.js` | Connectivity, with the networks given by Node |
| `src/http.js` | Http, with the `fetch` of Node |
| `src/color.js` | Color, and mixing two colours |
| `src/ui/gestures.js` | Mouse events to gestures |
| `src/ui/animation.js`, `src/ui/keyframes.js` | `animate()` and Animation, CSS animations |
| `src/ui/length.js` | Length: `View.toPixels()` turns all lengths into pixels |
| `src/ui/font.js` | Font properties to wxFont |
| `src/ui/*.js` | The components, by theme |
| `test/logic.test.js`, `test/binding.test.js`, `test/connectivity.test.js`, `test/settings.test.js`, `test/http.test.js`, `test/file-system.test.js`, `test/utils.test.js` | Tests without a window |
| `test/ui.test.js`, `test/components.test.js`, `test/view.test.js`, `test/style.test.js`, `test/effects.test.js`, `test/motion.test.js` | Tests in a window |
| `examples/hello-world` | A NativeScript app, with its Rollup configuration |
| `examples/kitchen-sink` | An app showing all the features: a page for each theme, listed in `app/demos.ts` |
| `scripts/screenshot.js` | Opens each built example, and saves a picture of its window alone in `screenshots/windows`, `macos` or `linux` |

### Life of a view

1. The builder creates the views, without any wxWindow, then the binding context gives them their values
2. `attach()` finds the styles, creates the wxWindow with `createNative()`, applies the properties, then does the same
   for the children
3. `requestLayout()` waits for the end of the current changes, then lays out the whole window. `measureContent()` returns
   the size that a view would like, `placeContent()` places its children. Everything is in pixels
4. `detach()` hides the wxWindow, and destroys it later: one of its event handlers may be running

### Adding a component

1. A class extending `View`, or `Container` for a layout, with `createNative(parent)`
2. `defineProperties(Class, { name: { default, parse, inherited, affectsLayout, apply } })`. `parse` turns a text from
   XML or CSS into a value, `apply` shows it in the wxWindow
3. After an action of the user, `setFromNative(name, value)`, which also updates the bindings
4. An export in `src/index.js`, a test, a demo in `examples/kitchen-sink`, the mapping below and README.md

## Mapping

| NativeScript | wxWidgets | Notes |
| --- | --- | --- |
| Layouts, `ContentView`, `Page`, `Frame`, `ActionBar` | wxPanel | Layout computed in JS, borders painted in JS |
| `LiquidGlass`, `LiquidGlassContainer` | wxPanel | Without the iOS effect |
| `ScrollView` | wxScrolledWindow | |
| `RootLayout` | wxPanel, a wxFrame without borders for each open view | The shade cover is translucent |
| `SplitView` | wxSplitterWindow, one inside another | |
| `TabView`, `SegmentedBar` | wxNotebook, a row of wxToggleButton | |
| `ListView` | wxRecycledList | Its rows are told their height with `SetMinSize` |
| `Repeater` | wxPanel | |
| `Label`, `Button` | wxStaticText, wxButton | |
| `Label` with a `FormattedString`, a border, a padding, `maxLines`… | wxPanel | Painted in JS: a wxStaticText has none of them |
| `Image` | wxStaticBitmap | A URL is downloaded with Http, `isLoading` is then true |
| `TextField`, `TextView`, `SearchBar` | wxTextCtrl, wxSearchCtrl | |
| `Switch`, `Slider`, `Progress`, `ActivityIndicator` | wxCheckBox, wxSlider, wxGauge, wxActivityIndicator | |
| `ListPicker`, `DatePicker`, `TimePicker` | wxListBox, wxDatePickerCtrl, wxTimePickerCtrl | |
| `HtmlView`, `WebView` | wxHtmlWindow, wxWebView | |
| `Placeholder` | The wxWindow made by the app | Not in the examples: it needs code for one platform |
| `ProxyViewContainer` | None | The layout above places its children: `layoutChildren` |
| Gestures | `wxEVT_LEFT_DOWN`, `LEFT_UP`, `LEFT_DCLICK`, `MOTION`, `LEAVE_WINDOW`, `CaptureMouse()` | `wxEVT_BUTTON` for the `tap` of a `Button` |
| Transitions | None, or a translucent wxFrame for `fade` | The pages move side by side: they must not overlap |
| Animations | None | A timer changes the properties of the view |
| Dialogs, `showModal` | wxDialog, `ShowModalAsync` | Node keeps running |

## Status

| Platform | Status |
| --- | --- |
| Windows x64 | Tests pass, the examples work |
| Linux x64 | The examples open in an Ubuntu 22.04 container. 3 tests fail there: a disabled view keeps the press, a `Button` keeps its last background, and the width of a text with `letterSpacing` |
| macOS | The examples open. The tests were not run |
| iOS and Android builds of the examples | Never tried |

Not done: `rotate`, the `pinch` and `rotation` gestures.

### What to know about wxWidgets

- Views overlapping in the same parent are not reliable on Windows: wxWidgets leaves out `WS_CLIPSIBLINGS`, so a view
  which is painted again covers the ones above it, such as a button over a `ListView`. Use a `RootLayout`. A real solution
  needs a way to set this style in wx-node
- There, `Raise()` changes the order in a way that looks reversed: do not use it on views, only on windows
- A child window cannot be translucent: `View.backdrop` gives the colour behind a view
- Moving a visible wxWindow takes up to 30 ms, as its parent is painted again: `Frame` hides a page during its layout
- Creating wxWindows in a visible one is slow without `Freeze()`: see `View.withoutPainting()`
- A press captures the mouse if the view has `capturesMouse`: layouts, `Label`, `Image`. The native controls capture it
  themselves: their press is followed through all the views, and is cancelled when the mouse leaves the window
- The mouse must be released before a dialog opens: call `cancelPress()` before `ShowModalAsync()`
- wx-node cannot tell the theme of the system: `Application` looks at the background of its window. It has no way to select a
  part of a text, to change the colour of a hint, or to convert an image
- A child window is opaque: a view without a background paints again the part of its parents which is behind it, in
  `drawBehind()`. `paintsBox` tells the views doing it. For the others, `solidColor` replaces a gradient
- Accessibility: Windows reads the label of a wxPanel. For the rest, wx-node would need `wxAccessible`
- The loop of wx-node may stop until the next event if another program captures the window, with `PrintWindow`
- Two wxGraphicsContext on the same wxDC hide what the first one painted
- An unknown constant, such as `wx.wxALIGN_CENTRE_HORIZONTAL`, is undefined: check its name in wx-node
- wx-node has no class for the displays: `Screen` gives the size of the window
- `SetBackgroundColour()` needs a colour: `View.nativeBackground` keeps the one of a native control, to give it back
- `GetTextExtent()` of a wxWindow is wrong for the symbols missing in the font, such as ⌫: only a wxGraphicsContext knows their
  size, while painting. See `correctSize()`
- `wxST_NO_AUTORESIZE` keeps an old best size after `SetLabel()`
- `wxSplitterWindow` ignores its gravity the first time it is resized: `SplitView` computes the width of its last column
