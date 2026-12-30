import os from 'node:os';
import { Application } from './application.js';
import { getScale } from './ui/length.js';

export const isAndroid = false;
export const isIOS = false;
export const isVisionOS = false;
export const isTvOS = false;
export const isApple = false;
export const isDesktop = true;

export const platformNames = { android: 'Android', ios: 'iOS', visionos: 'visionOS', tvos: 'tvOS', apple: 'apple', desktop: 'Desktop' };

export const Device = {
    os: 'Desktop',
    osVersion: os.release(),
    deviceType: 'Desktop',
    language: Intl.DateTimeFormat().resolvedOptions().locale,
};

/** The window of the app takes the place of the screen of a phone. */
export const Screen = {
    mainScreen: {
        get scale() {
            return getScale();
        },
        get widthPixels() {
            return this.widthDIPs * this.scale;
        },
        get heightPixels() {
            return this.heightDIPs * this.scale;
        },
        get widthDIPs() {
            return Application.desktop.GetClientSize().width / this.scale;
        },
        get heightDIPs() {
            return Application.desktop.GetClientSize().height / this.scale;
        },
    },
};
