import { Container } from './layouts.js';
import { defineProperties } from './property.js';

const sum = (values) => values.reduce((total, value) => total + value, 0);

/** Space before the first child, and between the children. */
const getSpacing = (justifyContent, free, count) =>
    ({
        'flex-end': [free, 0],
        center: [free / 2, 0],
        'space-between': [0, 1 < count ? free / (count - 1) : 0],
        'space-around': [free / count / 2, free / count],
        'space-evenly': [free / (count + 1), free / (count + 1)],
    })[justifyContent] ?? [0, 0];

/** The children follow each other along the main axis: horizontal for `row`, vertical for `column`. */
export class FlexboxLayout extends Container {
    get #isRow() {
        return this.flexDirection.startsWith('row');
    }

    /** Splits the children into lines, and gives them their size along the main axis. */
    #getLines(width, height) {
        const isRow = this.#isRow;
        const available = isRow ? width : height;
        const lines = [];
        const children = this.layoutChildren.filter(({ visibility }) => !visibility.startsWith('collapse'));
        for (const child of children.sort((a, b) => a.order - b.order)) {
            const size = child.measure(width, height);
            const main = isRow ? size.width : size.height;
            const line = lines.at(-1);
            const isFull = line && 'nowrap' !== this.flexWrap && sum(line.map((item) => item.main)) + main > available;
            if (!line || isFull) lines.push([]);
            lines.at(-1).push({ child, main });
        }
        const natural = Math.max(0, ...lines.map((line) => sum(line.map(({ main }) => main))));
        for (const line of lines) {
            const free = Infinity === available ? 0 : available - sum(line.map(({ main }) => main));
            const getWeight = ({ child, main }) => (0 < free ? child.flexGrow : child.flexShrink * main);
            const weights = line.map(getWeight);
            const total = sum(weights);
            line.forEach((item, i) => {
                if (total) item.main = Math.max(0, item.main + (free * weights[i]) / total);
                item.cross = isRow ? item.child.measure(item.main, height).height : item.child.measure(width, item.main).width;
            });
        }
        return { lines, natural, crosses: lines.map((line) => Math.max(...line.map(({ cross }) => cross))) };
    }

    measureContent(width, height) {
        const { natural, crosses } = this.#getLines(width, height);
        return this.#isRow ? { width: natural, height: sum(crosses) } : { width: sum(crosses), height: natural };
    }

    placeContent(x, y, width, height) {
        const isRow = this.#isRow;
        const isReversed = this.flexDirection.endsWith('reverse');
        const [mainSize, crossSize] = isRow ? [width, height] : [height, width];
        const { lines, crosses } = this.#getLines(width, height);
        const extra = Math.max(0, crossSize - sum(crosses)) / lines.length;
        let crossStart = 0;
        lines.forEach((line, i) => {
            const lineSize = crosses[i] + extra;
            const lineStart = 'wrap-reverse' === this.flexWrap ? crossSize - crossStart - lineSize : crossStart;
            const free = Math.max(0, mainSize - sum(line.map(({ main }) => main)));
            const [before, between] = getSpacing(this.justifyContent, free, line.length);
            let mainStart = before;
            for (const { child, main, cross } of line) {
                const alignment = 'auto' === child.alignSelf ? this.alignItems : child.alignSelf;
                const isStretched = 'stretch' === alignment && [undefined, 'auto'].includes(isRow ? child.height : child.width);
                const size = isStretched ? lineSize : Math.min(cross, lineSize);
                const ratio = { center: 0.5, 'flex-end': 1 }[alignment] ?? 0;
                const start = isReversed ? mainSize - mainStart - main : mainStart;
                const offset = lineStart + (lineSize - size) * ratio;
                if (isRow) child.place(x + start, y + offset, main, size);
                else child.place(x + offset, y + start, size, main);
                mainStart += main + between;
            }
            crossStart += lineSize;
        });
    }
}

const layoutProperty = (value) => ({ default: value, affectsLayout: true });

defineProperties(FlexboxLayout, {
    flexDirection: layoutProperty('row'),
    flexWrap: layoutProperty('nowrap'),
    justifyContent: layoutProperty('flex-start'),
    alignItems: layoutProperty('stretch'),
});
