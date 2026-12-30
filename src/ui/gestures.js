import wx from 'wx-node';
import { Application } from '../application.js';

const MOVE_THRESHOLD = 8;
const SWIPE_DISTANCE = 50;
const SWIPE_DURATION = 400;
const LONG_PRESS_DELAY = 500;
const DOUBLE_TAP_DELAY = 300;

const withNames = (values) => ({ ...values, ...Object.fromEntries(Object.entries(values).map(([name, value]) => [value, name])) });

export const GestureTypes = withNames({ tap: 1, doubleTap: 2, pinch: 4, pan: 8, swipe: 16, rotation: 32, longPress: 64, touch: 128 });
export const GestureStateTypes = withNames({ cancelled: 0, began: 1, changed: 2, ended: 3 });
export const SwipeDirection = withNames({ right: 1, left: 2, up: 4, down: 8 });
export const TouchAction = { down: 'down', up: 'up', move: 'move', cancel: 'cancel' };

/** The names of the events for `GestureTypes.tap | GestureTypes.pan`, or for a text. */
export function getEventNames(names) {
    if ('number' !== typeof names) return names;
    return Object.keys(GestureTypes).filter((name) => names & GestureTypes[name] && Number.isNaN(Number(name))).join();
}

/** The press in progress: { view, start, time, isMoved, isLong, timer }. */
let press = null;
let pendingTap = null;

const findListener = (view, name) => {
    let found = view;
    while (found && !found.hasListeners(name)) found = found.parent;
    return found;
};

/**
 * Calls the listeners of a gesture, on the first view having some, from this one up to the page.
 * @param point position of the mouse on the screen, if any
 */
export function sendGesture(target, name, point, data) {
    const view = findListener(target, name);
    if (!view?.isInteractive) return false;
    const { x, y } = point && view.desktop ? view.desktop.ScreenToClient(point) : { x: 0, y: 0 };
    const pointer = { getX: () => x / view.toPixels(1), getY: () => y / view.toPixels(1) };
    view.notify({
        eventName: name,
        type: GestureTypes[name],
        view,
        ...pointer,
        getPointerCount: () => 1,
        getActivePointers: () => [pointer],
        getAllPointers: () => [pointer],
        ...data,
    });
    return true;
}

const toArray = ({ x, y }) => [x, y];

function getDelta(point) {
    const scale = press.view.toPixels(1);
    return { deltaX: (point.x - press.start.x) / scale, deltaY: (point.y - press.start.y) / scale };
}

function onDown(view, point) {
    clearTimeout(press?.timer);
    const current = { view, start: point, time: performance.now(), isMoved: false, isLong: false };
    press = current;
    if (findListener(view, 'longPress')) {
        current.timer = setTimeout(() => {
            if (!view.desktop) return;
            current.isLong = sendGesture(view, 'longPress', toArray(point), { state: GestureStateTypes.began });
        }, LONG_PRESS_DELAY);
    }
    sendGesture(view, 'touch', toArray(point), { action: TouchAction.down });
}

function onMove(point) {
    if (!press.view.desktop) {
        press = null;
        return;
    }
    sendGesture(press.view, 'touch', toArray(point), { action: TouchAction.move });
    if (!press?.view.desktop) return;
    const delta = getDelta(point);
    const wasMoved = press.isMoved;
    if (!wasMoved && MOVE_THRESHOLD > Math.hypot(delta.deltaX, delta.deltaY)) return;
    press.isMoved = true;
    clearTimeout(press.timer);
    const state = wasMoved ? GestureStateTypes.changed : GestureStateTypes.began;
    sendGesture(press.view, 'pan', toArray(point), { ...delta, state });
}

function getSwipeDirection({ deltaX, deltaY }) {
    if (SWIPE_DISTANCE > Math.max(Math.abs(deltaX), Math.abs(deltaY))) return null;
    if (Math.abs(deltaX) > Math.abs(deltaY)) return 0 < deltaX ? SwipeDirection.right : SwipeDirection.left;
    return 0 < deltaY ? SwipeDirection.down : SwipeDirection.up;
}

/** Waits before a tap if it can be the first half of a double one. */
function tap(view, point) {
    if (view.hasNativeTap) return;
    if (!findListener(view, 'doubleTap')) {
        view.raiseTap(toArray(point));
        return;
    }
    clearTimeout(pendingTap);
    pendingTap = setTimeout(() => view.desktop && view.raiseTap(toArray(point)), DOUBLE_TAP_DELAY);
}

/** @param released view under the mouse, or null if the mouse has left the window */
function onUp(released, point) {
    const { view, isMoved, isLong, time, timer } = press;
    const delta = getDelta(point);
    clearTimeout(timer);
    press = null;
    if (!view.desktop) return;
    sendGesture(view, 'touch', toArray(point), { action: released ? TouchAction.up : TouchAction.cancel });
    if (isLong) sendGesture(view, 'longPress', toArray(point), { state: GestureStateTypes.ended });
    if (isMoved) {
        const direction = getSwipeDirection(delta);
        sendGesture(view, 'pan', toArray(point), { ...delta, state: GestureStateTypes.ended });
        if (direction && SWIPE_DURATION > performance.now() - time) sendGesture(view, 'swipe', toArray(point), { direction });
    } else if (view === released) {
        view.ignoresNextTap = isLong;
        if (!isLong) tap(view, point);
    }
}

function onDoubleClick(view, point) {
    clearTimeout(pendingTap);
    if (findListener(view, 'doubleTap')) sendGesture(view, 'doubleTap', toArray(point));
    else onDown(view, point);
}

const isInApp = ({ x, y }) => {
    const window = Application.activeWindow;
    if (!window) return false;
    const { width, height } = window.GetClientSize();
    const position = window.ScreenToClient([x, y]);
    return 0 <= position.x && 0 <= position.y && width > position.x && height > position.y;
};

/** Turns the mouse events of a view into gestures. A press ends when the mouse leaves the window. */
export function listenToPointer(view) {
    const native = view.desktop;
    const bind = (type, handler) =>
        native.Bind(type, (event) => {
            event.Skip();
            if (view.desktop) handler(native.ClientToScreen(event.position));
        });
    bind(wx.wxEVT_LEFT_DOWN, (point) => onDown(view, point));
    bind(wx.wxEVT_LEFT_DCLICK, (point) => onDoubleClick(view, point));
    bind(wx.wxEVT_LEFT_UP, (point) => press && onUp(view, point));
    bind(wx.wxEVT_MOTION, (point) => press && onMove(point));
    bind(wx.wxEVT_LEAVE_WINDOW, (point) => press && !isInApp(point) && onUp(null, point));
}
