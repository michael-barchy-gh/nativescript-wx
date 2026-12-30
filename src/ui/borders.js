import wx from 'wx-node';
import { Length, parseSides } from './length.js';

const SIDES = ['Top', 'Right', 'Bottom', 'Left'];
const CORNERS = ['TopLeft', 'TopRight', 'BottomRight', 'BottomLeft'];
/** Position of the control points of a curve close to a quarter of a circle. */
const CURVE = 0.5523;

const refresh = (view) => view.desktop.Refresh();

/** Checks up to four lengths, but keeps their text. */
function parseLengths(text) {
    parseSides(text);
    return text;
}

const width = { parse: Length.parse, affectsLayout: true, apply: refresh };
const radius = { parse: Length.parse, apply: refresh };

export const borderProperties = {
    borderWidth: { ...width, default: 0, parse: parseLengths },
    borderColor: { default: 'black', apply: refresh },
    borderRadius: { ...radius, default: 0, parse: parseLengths },
    ...Object.fromEntries(SIDES.flatMap((side) => [[`border${side}Width`, width], [`border${side}Color`, { apply: refresh }]])),
    ...Object.fromEntries(CORNERS.map((corner) => [`border${corner}Radius`, radius])),
};

/** The widths of the four borders of a view, in pixels. */
export function getBorderWidths(view) {
    const widths = parseSides(view.borderWidth);
    return SIDES.map((side, i) => view.toPixels(view[`border${side}Width`] ?? widths[i]));
}

/** The colours of the borders: a space inside `rgb(1, 2, 3)` does not separate two of them. */
function getColors(view) {
    const [top, right = top, bottom = top, left = right] = view.borderColor.trim().split(/\s+(?![^(]*\))/);
    return [top, right, bottom, left].map((color, i) => view.fade(view[`border${SIDES[i]}Color`] ?? color));
}

/** The radius of each corner, reduced if two of them need more room than a side has. */
function getRadii(view, boxWidth, boxHeight) {
    const lengths = parseSides(view.borderRadius);
    const radii = CORNERS.map((corner, i) => view.toPixels(view[`border${corner}Radius`] ?? lengths[i]));
    const ratios = radii.map((value, i) => (i % 2 ? boxHeight : boxWidth) / (value + radii[(i + 1) % 4] || 1));
    return radii.map((value) => value * Math.min(1, ...ratios));
}

function fillBox(gc, color, [left, top, right, bottom], [topLeft, topRight, bottomRight, bottomLeft]) {
    if (left >= right || top >= bottom) return;
    const path = gc.CreatePath();
    const drawCorner = (x, y, dx1, dy1, dx2, dy2) => {
        path.AddLineToPoint(x + dx1, y + dy1);
        const near = 1 - CURVE;
        if (dx1 || dy1) path.AddCurveToPoint(x + dx1 * near, y + dy1 * near, x + dx2 * near, y + dy2 * near, x + dx2, y + dy2);
    };
    path.MoveToPoint(left + topLeft, top);
    drawCorner(right, top, -topRight, 0, 0, topRight);
    drawCorner(right, bottom, 0, -bottomRight, -bottomRight, 0);
    drawCorner(left, bottom, bottomLeft, 0, 0, -bottomLeft);
    drawCorner(left, top, 0, topLeft, topLeft, 0);
    path.CloseSubpath();
    gc.SetBrush(new wx.wxBrush(color));
    gc.FillPath(path);
}

/** Each border is a trapezium, cut at the corners. */
function drawSides(gc, colors, [left, top, right, bottom], [innerLeft, innerTop, innerRight, innerBottom]) {
    const outer = [[left, top], [right, top], [right, bottom], [left, bottom]];
    const inner = [[innerLeft, innerTop], [innerRight, innerTop], [innerRight, innerBottom], [innerLeft, innerBottom]];
    colors.forEach((color, i) => {
        const next = (i + 1) % 4;
        const path = gc.CreatePath();
        path.MoveToPoint(...outer[i]);
        for (const point of [outer[next], inner[next], inner[i]]) path.AddLineToPoint(...point);
        path.CloseSubpath();
        gc.SetBrush(new wx.wxBrush(color));
        gc.FillPath(path);
    });
}

/**
 * Paints the background and the borders of a view. Borders of several colours have no radius.
 * @returns the wxGraphicsContext, for what is painted above: two of them on the same wxDC would hide each other
 */
export function paintBox(view, dc) {
    const { width: boxWidth, height: boxHeight } = view.desktop.GetClientSize();
    const widths = getBorderWidths(view);
    const [top, right, bottom, left] = widths;
    const visibleColors = getColors(view).filter((color, i) => 0 < widths[i]);
    const isPlain = 1 >= new Set(visibleColors).size;
    const radii = isPlain ? getRadii(view, boxWidth, boxHeight) : [0, 0, 0, 0];
    const hasRadius = radii.some((value) => 0 < value);
    dc.SetBackground(new wx.wxBrush(hasRadius ? (view.parent?.backdrop ?? 'white') : view.backdrop));
    dc.Clear();
    const gc = wx.wxGraphicsContext.Create(dc);
    if (!hasRadius && !visibleColors.length) return gc;
    gc.SetPen(null);
    const outer = [0, 0, boxWidth, boxHeight];
    const inner = [left, top, boxWidth - right, boxHeight - bottom];
    if (!isPlain) {
        drawSides(gc, getColors(view), outer, inner);
        return gc;
    }
    if (visibleColors.length) fillBox(gc, visibleColors[0], outer, radii);
    fillBox(gc, view.backdrop, inner, radii.map((value, i) => Math.max(0, value - Math.max(widths[i], widths[(i + 3) % 4]))));
    return gc;
}
