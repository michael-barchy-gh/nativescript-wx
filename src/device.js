import os from 'node:os';

export const isAndroid = false;
export const isIOS = false;
export const isDesktop = true;

export const Device = {
    os: 'Desktop',
    osVersion: os.release(),
    deviceType: 'Desktop',
    language: Intl.DateTimeFormat().resolvedOptions().locale,
};
