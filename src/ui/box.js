import wx from 'wx-node';
import { getAlpha, withAlpha } from '../color.js';
import { createGradientBrush, drawImage, forEachShadowLayer, parseBackgroundImage, parseShadows } from './background.js';
import { createBoxPath, drawSides, getBorders, getRadii } from './borders.js';

let areEffectsUsed = false;

/** The first view behind having a wxWindow. */
function getBehind(view) {
    let behind = view.parent;
    while (behind && !behind.desktop) behind = behind.parent;
    return behind;
}

/** A gradient, an image or a shadow is also painted by the views in front of it: each layout then paints the window again. */
export function refreshEffects(view) {
    if (!areEffectsUsed) return;
    view.desktop?.Refresh();
    getBehind(view)?.desktop.Refresh();
}

const applyImage = (view) => {
    areEffectsUsed = true;
    view.applyBackground();
};

export const effectProperties = {
    backgroundImage: { parse: parseBackgroundImage, apply: applyImage },
    backgroundSize: { apply: applyImage },
    backgroundPosition: { apply: applyImage },
    backgroundRepeat: { apply: applyImage },
    boxShadow: {
        parse(text) {
            parseShadows(text);
            return text;
        },
        apply(view) {
            areEffectsUsed = true;
            refreshEffects(view);
        },
    },
};

const isOpaque = ({ backgroundColor, opacity }) => Boolean(backgroundColor) && 1 === getAlpha(backgroundColor) && 1 <= opacity;

/** Whether there is a gradient or an image behind a view, which its parents let through. */
export function hasImageBehind(view) {
    for (let behind = getBehind(view); behind?.paintsBox; behind = getBehind(behind)) {
        if (behind.backgroundImage) return true;
        if (isOpaque(behind)) return false;
    }
    return false;
}

/** Whether what is behind a view can be seen: a single colour is already mixed with its own. */
const isSeeThrough = (view) => !isOpaque(view) && hasImageBehind(view);

const grow = ([left, top, right, bottom], size) => [left - size, top - size, right + size, bottom + size];
const growRadii = (radii, size) => radii.map((radius) => (radius ? Math.max(0, radius + size) : 0));

function fill(gc, brush, box, radii) {
    if (!brush || box[0] >= box[2] || box[1] >= box[3]) return;
    gc.SetBrush(brush);
    gc.FillPath(createBoxPath(gc, box, radii));
}

/** Paints the shadows of the views inside another one, in an area of it. */
function drawShadows(gc, parent, area) {
    if (!areEffectsUsed) return;
    for (const child of parent.layoutChildren) {
        if (!child.boxShadow || !child.desktop?.IsShown()) continue;
        const { x: left, y: top } = child.desktop.GetPosition();
        const { width, height } = child.desktop.GetSize();
        const radii = getRadii(child, width, height);
        forEachShadowLayer(child, (color, x, y, size) => {
            const box = grow([left + x, top + y, left + x + width, top + y + height], size);
            const isSeen = box[0] < area[2] && box[1] < area[3] && box[2] > area[0] && box[3] > area[1];
            if (isSeen) fill(gc, new wx.wxBrush(color), box, growRadii(radii, size));
        });
    }
}

/** Paints the part of the parent which is behind a view. */
function drawBehind(gc, view, width, height) {
    const behind = getBehind(view);
    if (!behind?.paintsBox) return;
    const { x, y } = behind.desktop.ScreenToClient(view.desktop.ClientToScreen([0, 0]));
    gc.PushState();
    gc.Translate(-x, -y);
    drawBox(gc, behind, [x, y, x + width, y + height]);
    gc.PopState();
}

/** The colour under the image of a view: null if it lets another image through. */
function getFillColor(view, isThrough) {
    const { backgroundColor, opacity } = view;
    if (isThrough) return backgroundColor ? withAlpha(backgroundColor, opacity) : null;
    return backgroundColor ? view.fade(backgroundColor) : (view.parent?.backdrop ?? 'white');
}

/** Paints the background and the borders of a view, then the shadows of its children, in an area of it. */
function drawBox(gc, view, area) {
    const { width, height } = view.desktop.GetClientSize();
    const { widths, colors, isPlain } = getBorders(view);
    const [top, right, bottom, left] = widths;
    const isBordered = widths.some((size) => 0 < size);
    const isUniform = isPlain && widths.every((size) => size === top);
    const radii = isPlain ? getRadii(view, width, height) : [0, 0, 0, 0];
    const hasRadius = radii.some((radius) => 0 < radius);
    const isThrough = isSeeThrough(view);
    if (isThrough || hasRadius) drawBehind(gc, view, width, height);

    const outer = [0, 0, width, height];
    const inner = [left, top, width - right, height - bottom];
    let [box, boxRadii] = [outer, radii];
    if (isBordered && isUniform) [box, boxRadii] = [grow(outer, -top / 2), growRadii(radii, -top / 2)];
    else if (isBordered && isPlain && hasRadius && !isThrough) {
        fill(gc, new wx.wxBrush(colors.find((color, i) => 0 < widths[i])), outer, radii);
        [box, boxRadii] = [inner, radii.map((radius, i) => Math.max(0, radius - Math.max(widths[i], widths[(i + 3) % 4])))];
    }
    const color = getFillColor(view, isThrough);
    if (color) fill(gc, new wx.wxBrush(color), box, boxRadii);
    if (view.backgroundImage) {
        const brush = createGradientBrush(gc, view.backgroundImage, width, height, view.opacity);
        if (brush) fill(gc, brush, box, boxRadii);
        else drawImage(gc, view, inner);
    }
    if (isBordered && isUniform) {
        gc.SetPen(new wx.wxPen(colors[0], top));
        gc.StrokePath(createBoxPath(gc, box, boxRadii));
        gc.SetPen(null);
    } else if (isBordered && (!isPlain || !hasRadius || isThrough)) drawSides(gc, colors, outer, inner);
    drawShadows(gc, view, area ?? outer);
}

/**
 * Paints the box of a view, on the wxDC of its wxWindow.
 * @returns the wxGraphicsContext, for what is painted above: two of them on the same wxDC would hide each other
 */
export function paintBox(view, dc) {
    dc.SetBackground(new wx.wxBrush(view.parent?.backdrop ?? 'white'));
    dc.Clear();
    const gc = wx.wxGraphicsContext.Create(dc);
    gc.SetPen(null);
    drawBox(gc, view);
    return gc;
}
