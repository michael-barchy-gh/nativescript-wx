# hello-world

A small NativeScript app for the desktop: a page with a binding, a `TextField` and a `Button`, a `ListView` of
previous greets, and navigation to a second page.

It shows the basic path of the library: the XML creates the views, the model gives the values, and `Frame` moves
between pages.

## Files

| File | Content |
| --- | --- |
| `app/app.ts` | Runs the app with the `app-root` page |
| `app/app-root.xml` | The root `Frame`, showing `pages/home-page` |
| `app/pages/home-page.xml` | The page: `Image`, `TextField`, `Button`, `ListView` |
| `app/pages/home-page.ts` | Binds the page to `HomeModel` and handles the list item tap |
| `app/models/home-model.ts` | The `Observable` data and the `Greet` logic |
| `app/pages/greeting-page.xml` | The page shown after a list item is tapped |

## Run

```sh
npm install
npm run build
npm start
```

`npm start` runs the desktop window with Node.

## Desktop variants

- `home-page.desktop.css` would add styles for the desktop. This example has none, so the same files run on both.
- The `Image` uses a base64 data URI, so no image file is needed.

## Notes

- The list item opens `greeting-page` with the greet text as its context.
- The window uses the default title and size; see `Application.windowOptions` in the project README to change them.

## Screenshots

| Windows | macOS | Linux |
| --- | --- | --- |
| <img src="../../screenshots/windows/hello-world.png" alt="hello-world on Windows" width="240"> | <img src="../../screenshots/macos/hello-world.png" alt="hello-world on macOS" width="240"> | <img src="../../screenshots/linux/hello-world.png" alt="hello-world on Linux" width="240"> |
