import wx from 'wx-node';
import { Application } from '../application.js';
import { getCurve, runFrames } from './animation.js';

const DEFAULT_DURATION = 300;
/** Where the pages go. */
const DIRECTIONS = { slide: [-1, 0], slideLeft: [-1, 0], slideRight: [1, 0], slideTop: [0, -1], slideBottom: [0, 1] };

/** The two pages move side by side. */
function createSlide(frame, previous, page, [dx, dy]) {
    return {
        show(progress) {
            const { width, height } = frame.desktop.GetClientSize();
            const move = (view, distance) => view.desktop?.SetPosition([Math.round(dx * width * distance), Math.round(dy * height * distance)]);
            move(previous, progress);
            move(page, progress - 1);
        },
        end() {},
    };
}

/** The colour of the new page covers the old one, then goes away: only a window of its own can be translucent. */
function createFade(frame, previous, page) {
    const style = wx.wxFRAME_FLOAT_ON_PARENT | wx.wxFRAME_NO_TASKBAR | wx.wxBORDER_NONE;
    const cover = new wx.wxFrame(Application.activeWindow, wx.wxID_ANY, '', null, null, style);
    cover.SetBackgroundColour(page.backdrop);
    cover.SetTransparent(0);
    return {
        show(progress) {
            const isCovered = 0.5 <= progress;
            page.desktop.Show(isCovered);
            previous.desktop?.Show(!isCovered);
            const { width, height } = frame.desktop.GetClientSize();
            cover.SetPosition(Object.values(frame.desktop.ClientToScreen([0, 0])));
            cover.SetSize([width, height]);
            cover.SetTransparent(Math.round(255 * (1 - Math.abs(1 - 2 * progress))));
            if (!cover.IsShown()) cover.Show();
        },
        end() {
            if (cover.IsAlive()) cover.Destroy();
        },
    };
}

/**
 * Replaces a page of a frame by another one, both being there.
 * @param options { name, duration, curve }
 * @param onEnd called once, when the new page is in its place
 * @returns { update, finish }, or null if the name is unknown: `update()` shows the pages again after a layout
 */
export function playTransition(frame, previous, page, { name, duration = DEFAULT_DURATION, curve }, isBack, onEnd) {
    const direction = DIRECTIONS[name]?.map((value) => (isBack ? -value : value));
    if (!direction && 'fade' !== name) return null;
    const effect = direction ? createSlide(frame, previous, page, direction) : createFade(frame, previous, page);
    const getProgress = getCurve(curve);
    let progress = 0;
    const update = () => effect.show(progress);
    const finish = () => {
        stop();
        progress = 1;
        if (frame.desktop && page.desktop) {
            update();
            page.desktop.Refresh();
        }
        effect.end();
        onEnd();
    };
    const stop = runFrames(
        page,
        (time) => {
            if (time >= duration) {
                finish();
                return false;
            }
            progress = getProgress(time / duration);
            update();
            return true;
        },
        () => effect.end(),
    );
    update();
    return { update, finish };
}
