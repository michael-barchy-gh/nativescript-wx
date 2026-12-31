# clock

A live clock for the desktop: a large time in a small window, updated every second.

The time comes from a `ClockModel` that schedules the next tick on the second boundary with `Utils` timers, so the
clock does not drift and does not need an `Interval` that NativeScript may not expose.

## Files

| File | Content |
| --- | --- |
| `app/app.ts` | Runs the app with the `app-root` page |
| `app/app-root.xml` | The root `Frame`, showing `pages/clock-page` |
| `app/pages/clock-page.ts` | Binds the page to `ClockModel` and starts it |
| `app/models/clock-model.ts` | The `Observable` time and its timer |
| `app/pages/clock-page.xml` | The `ActionBar` and the time `Label` |
| `app/app.css` | The window options and the look of the time |
| `app/app.linux.css` | A smaller time on Linux, whose font is wider |

## Run

```sh
npm install
npm run build
npm start
```

`npm start` runs the desktop window with Node.

## Desktop variants

- The `ActionBar` is hidden when `Device.os` is `Desktop`, so the clock uses the whole window.
- `app.css` sets the window options: a 340x180 window, a close button only, not resizable, 85% transparent, and it is
  centred with `--window-center: true`.
- The window is positioned after it is shown, through `Window.Centre()` (wx-node).

## Notes

- The time is `HH:MM:SS`, and the tick runs on the next whole second, so it stays aligned to the clock.
- The page is unloaded when the window closes, which stops the timer.

## Screenshots

| Windows | macOS | Linux |
| --- | --- | --- |
| <img src="../../screenshots/windows/clock.png" alt="clock on Windows" width="200"> | <img src="../../screenshots/macos/clock.png" alt="clock on macOS" width="200"> | <img src="../../screenshots/linux/clock.png" alt="clock on Linux" width="200"> |
