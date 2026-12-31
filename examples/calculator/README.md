# calculator

A calculator for the desktop: a 5x4 keypad, a display, and a short "Copied" confirmation when the display is copied.

Keypad buttons are `Label` views with a `tap`, and all arithmetic lives in `CalculatorModel`, so the view only shows
and forwards presses. The desktop and the mobile layouts differ:

- Desktop: the buttons are fixed at 64x64 with a radius that makes them circles, through `app.desktop.css`.
- Mobile: the page sizes the cells from the screen on load, so the buttons stay square and fully rounded, and fades in.

## Files

| File | Content |
| --- | --- |
| `app/app.ts` | Runs the app with the `app-root` page |
| `app/app-root.xml` | The root `Frame`, showing `pages/calculator-page` |
| `app/pages/calculator-page.ts` | Binds the page, sizes the desktop/mobile buttons, handles taps and copy |
| `app/pages/calculator-page.xml` | The display, the 20 buttons, and the status label |
| `app/models/calculator-model.ts` | The arithmetic, the display and the copy feedback |
| `app/app.css` | The window options and the general look |
| `app/app.desktop.css` | The fixed desktop button size |
| `app/app.macos.css` | Centres the backspace symbol on macOS |

## Run

```sh
npm install
npm run build
npm start
```

`npm start` runs the desktop window with Node.

## Desktop variants

- `app.desktop.css` is read after `app.css` and only overrides the button size, so the desktop gets a fixed 64x64 grid
  and the mobile keeps the dynamic size.
- The window is 340x520, with a close button only, not resizable, and centred.

## Notes

- Tapping the display copies it to the clipboard and shows `Copied` for two seconds.
- A press gives the button a short opacity feedback.
- `onTap` forwards the text of the button to the model; the model owns `display`, the pending operator and the
  sign/percent/divide logic.

## Screenshots

| Windows | macOS | Linux |
| --- | --- | --- |
| <img src="../../screenshots/windows/calculator.png" alt="calculator on Windows" width="200"> | <img src="../../screenshots/macos/calculator.png" alt="calculator on macOS" width="200"> | <img src="../../screenshots/linux/calculator.png" alt="calculator on Linux" width="200"> |
