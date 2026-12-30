import { Observable } from '@nativescript/core';

interface Timers {
    clearTimeout: typeof clearTimeout;
    setTimeout: typeof setTimeout;
}

export class ClockModel extends Observable {
    private _time = '';
    private _timer: any;
    private _timers: Timers = globalThis;
    private _stopped = false;

    get time() {
        return this._time;
    }

    start(timers: Timers = globalThis) {
        this.stop();
        this._timers = timers;
        this._stopped = false;
        this.update();
        this._schedule();
    }

    stop() {
        this._stopped = true;
        if (this._timer) {
            this._timers.clearTimeout(this._timer);
            this._timer = null;
        }
    }

    private _schedule() {
        if (this._stopped) return;
        const delay = 1000 - (Date.now() % 1000);
        this._timer = this._timers.setTimeout(() => {
            if (this._stopped) return;
            this.update();
            this._schedule();
        }, delay);
    }

    private update() {
        if (this._stopped) return;
        const now = new Date();
        const h = String(now.getHours()).padStart(2, '0');
        const m = String(now.getMinutes()).padStart(2, '0');
        const s = String(now.getSeconds()).padStart(2, '0');
        this._time = `${h}:${m}:${s}`;
        this.notifyPropertyChange('time', this._time);
    }
}
