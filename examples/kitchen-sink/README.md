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
| `app/components/popup.*` | A popup component used by the popups demo |

## Run

```sh
npm install
npm run build
npm start
```

`npm start` runs the desktop window with Node.

## Desktop variants

- `app/pages/platforms-page.xml` has attributes for the desktop, such as `desktop:text`, and for one system, such as
  `windows:text`. The mobile versions ignore them.
- `app.css` centres the window with `--window-center: true`.

## Notes

- Type in the search box to filter the list by the title or the text of a demo; clearing it shows all the demos.
- The app logs `launch`, `displayed`, `suspend`, `resume`, `exit` and `systemAppearanceChanged` to the console, and
  sets the `upper` and `currency` converters used by the bindings demo.
- `WebView`, `HtmlView` and some native controls depend on the wx-node build: on Linux they may be missing.

## Screenshots

| Windows | macOS | Linux |
| --- | --- | --- |
| <img src="../../screenshots/windows/kitchen-sink.png" alt="kitchen-sink on Windows" width="240"> | <img src="../../screenshots/macos/kitchen-sink.png" alt="kitchen-sink on macOS" width="240"> | <img src="../../screenshots/linux/kitchen-sink.png" alt="kitchen-sink on Linux" width="240"> |
