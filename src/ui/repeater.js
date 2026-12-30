import { bindItem, createDefaultRow, defineItems, Items } from './items.js';
import { ContentView, StackLayout } from './layouts.js';

/** Creates a view for each item, in a StackLayout or in the layout given by `itemsLayout`. */
export class Repeater extends ContentView {
    itemTemplate = createDefaultRow;
    source = new Items(() => this.refresh());

    constructor() {
        super();
        super.addChild(new StackLayout());
    }

    get itemsLayout() {
        return this.content;
    }
    set itemsLayout(layout) {
        this.content = layout;
        this.refresh();
    }

    /** Called for the layout in `<Repeater.itemsLayout>`. */
    addChild(layout) {
        if (0 < this.children.length) this.removeChild(this.content);
        super.addChild(layout);
    }

    attach(parent) {
        this.refresh();
        super.attach(parent);
    }

    refresh() {
        if (!this.content) return;
        for (const child of [...this.content.children]) this.content.removeChild(child);
        for (const item of this.source.toArray()) {
            const view = this.itemTemplate();
            bindItem(view, item);
            this.content.addChild(view);
        }
    }
}

defineItems(Repeater);
