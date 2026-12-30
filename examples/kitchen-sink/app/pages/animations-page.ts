import { Animation, type AnimationDefinition, Color, CoreTypes, fromObject, type NavigatedData, type Page, type View } from '@nativescript/core';

const { easeInOut, spring } = CoreTypes.AnimationCurve;
const model = fromObject({ state: 'Ready' });
let box: View;
let sequence: Animation;

/** Tells when an animation is over, or cancelled. */
async function follow(name: string, animation: Promise<void>) {
    model.set('state', `${name}…`);
    try {
        await animation;
        model.set('state', `${name}: done`);
    } catch {
        model.set('state', `${name}: cancelled`);
    }
}

/** Changes the box, then puts it back. */
const play = (name: string, there: AnimationDefinition, back: AnimationDefinition) =>
    follow(name, box.animate({ duration: 500, ...there }).then(() => box.animate({ duration: 500, ...back })));

export function onNavigatingTo({ object }: NavigatedData) {
    const page = object as Page;
    page.bindingContext = model;
    box = page.getViewById('box');
}

export function onMove() {
    play('Move', { translate: { x: 200, y: 20 }, curve: spring }, { translate: { x: 0, y: 0 }, curve: easeInOut });
}

export function onScale() {
    play('Scale', { scale: { x: 1.5, y: 1.5 } }, { scale: { x: 1, y: 1 } });
}

export function onFade() {
    play('Fade', { opacity: 0.1 }, { opacity: 1 });
}

export function onColor() {
    play('Color', { backgroundColor: new Color('#10b981') }, { backgroundColor: new Color('#2563eb') });
}

export function onSequence() {
    if (sequence?.isPlaying) return;
    const steps = [{ x: 200, y: 0 }, { x: 200, y: 50 }, { x: 0, y: 50 }, { x: 0, y: 0 }];
    sequence = new Animation(steps.map((translate) => ({ target: box, translate, duration: 500 })), true);
    follow('Sequence', sequence.play());
}

export function onCancel() {
    if (sequence?.isPlaying) sequence.cancel();
}

export function onKeyframes() {
    box.className = box.className.includes('pulse') ? 'animated' : 'animated pulse';
}
