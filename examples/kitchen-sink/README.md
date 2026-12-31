# kitchen-sink

The app that shows the features of the library. The home page is a searchable list of demos, grouped by topic; tapping
an item opens its page. It uses a `RootLayout`, so the page is not the whole window and a shade can cover it.

The demos cover components, layouts, lists, styles, interactions, data, network, files, settings and the system. Each
one is a small page under `app/pages/`, listed in `app/demos.ts`.

## Files

| File | Content |
| --- | --- |
| `app/app.ts` | Runs the app and registers the converters and lifecycle logs |
| `app/app-root.xml` | The root `RootLayout` with a `Frame` |
| `app/demos.ts` | The groups and the list of demos, and the search filter |
| `app/pages/home-page.ts` / `.xml` | The `SearchBar` and the filtered `ListView` |
| `app/pages/*.ts` / `.xml` | One page per demo |
| `app/native-view.desktop.ts` | A desktop-only `Placeholder` view made with wx-node |
| `app/components/popup.*` | A popup component used by the popups demo |

## Run

```sh
npm install
npm run build
npm start
```

`npm start` runs the desktop window with Node.

## Desktop variants

- `app/native-view.desktop.ts` replaces `native-view.ts` for the desktop, thanks to the `moduleSuffixes` of the
  Rollup TypeScript plugin. It returns a `wxCheckBox` made with `wx` from `nativescript-wx`.
- `app/pages/native-page.xml` uses `desktop:text` to show text only on the desktop, and avoids `<desktop>` so the
  mobile build does not look for an unknown module.
- `app.css` centres the window with `--window-center: true`.

## Notes

- Type in the search box to filter the list by the title or the text of a demo; clearing it shows all the demos.
- The app logs `launch`, `displayed`, `suspend`, `resume`, `exit` and `systemAppearanceChanged` to the console, and
  sets the `upper` and `currency` converters used by the bindings demo.
- `WebView`, `HtmlView` and some native controls depend on the wx-node build: on Linux they may be missing.

## Screenshots

| Windows | macOS |
| --- | --- |
| <img src="../../screenshots/windows/kitchen-sink.png" alt="kitchen-sink on Windows" width="240"> | <img src="../../screenshots/macos/kitchen-sink.png" alt="kitchen-sink on macOS" width="240"> |
