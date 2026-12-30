import { Application } from '@nativescript/core';
import { log } from '~/lifecycle';

const { launchEvent, displayedEvent, suspendEvent, resumeEvent, exitEvent, systemAppearanceChangedEvent } = Application;
for (const name of [launchEvent, displayedEvent, suspendEvent, resumeEvent, exitEvent, systemAppearanceChangedEvent]) {
    Application.on(name, () => log(name));
}

Application.setResources({
    upper: (text: string) => `${text ?? ''}`.toUpperCase(),
    currency: {
        toView: (value: number, code: string) => `${Number(value).toFixed(2)} ${code}`,
        toModel: (text: string) => parseFloat(text) || 0,
    },
});

Application.run({ moduleName: 'app-root' });
