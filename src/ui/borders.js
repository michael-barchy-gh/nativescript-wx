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

/** { widths, colors, isPlain: whether the visible ones have the same colour }. A space in `rgb(1, 2, 3)` separates nothing. */
export function getBorders(view) {
    const widths = getBorderWidths(view);
    const [top, right = top, bottom = top, left = right] = view.borderColor.trim().split(/\s+(?![^(]*\))/);
    const colors = [top, right, bottom, left].map((color, i) => view.fade(view[`border${SIDES[i]}Color`] ?? color));
    return { widths, colors, isPlain: 1 >= new Set(colors.filter((color, i) => 0 < widths[i])).size };
}

/** The radius of each corner, reduced if two of them need more room than a side has. */
export function getRadii(view, boxWidth, boxHeight) {
    const lengths = parseSides(view.borderRadius);
    const radii = CORNERS.map((corner, i) => view.toPixels(view[`border${corner}Radius`] ?? lengths[i]));
    const ratios = radii.map((value, i) => (i % 2 ? boxHeight : boxWidth) / (value + radii[(i + 1) % 4] || 1));
    return radii.map((value) => value * Math.min(1, ...ratios));
}

/** The outline of a box, whose corners have a radius. */
export function createBoxPath(gc, [left, top, right, bottom], [topLeft, topRight, bottomRight, bottomLeft]) {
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
    return path;
}

/** Each border is a trapezium, cut at the corners. */
export function drawSides(gc, colors, [left, top, right, bottom], [innerLeft, innerTop, innerRight, innerBottom]) {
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
