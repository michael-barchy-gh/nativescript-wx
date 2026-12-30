import { Observable, Utils } from '@nativescript/core';

export class CalculatorModel extends Observable {
    private _display = '0';
    private _accumulator = 0;
    private _pendingOperator: string | null = null;
    private _fresh = true;

    private _status = '';
    private _statusOpacity = 0;

    get display() {
        return this._display;
    }

    get status() {
        return this._status;
    }

    get statusOpacity() {
        return this._statusOpacity;
    }

    press(key: string) {
        if ('0' <= key && key <= '9') {
            if (this._fresh) {
                this._display = key;
                this._fresh = false;
            } else {
                this._display = '0' === this._display ? key : `${this._display}${key}`;
            }
        } else if ('.' === key) {
            if (!this._display.includes('.')) this._display = `${this._display}.`;
            this._fresh = false;
        } else if ('C' === key || 'AC' === key) {
            this._display = '0';
            this._accumulator = 0;
            this._pendingOperator = null;
            this._fresh = true;
        } else if ('DEL' === key || '⌫' === key) {
            if (this._fresh) return;
            this._display = 1 < this._display.length ? this._display.slice(0, -1) : '0';
            if ('0' === this._display || '-' === this._display) this._display = '0';
        } else if ('±' === key) {
            this._display = `${-Number(this._display)}`;
        } else if ('%' === key) {
            this._display = `${Number(this._display) / 100}`;
        } else if ('=' === key) {
            this._applyPending();
            this._pendingOperator = null;
            this._fresh = true;
        } else {
            this._applyPending();
            this._pendingOperator = key;
            this._fresh = true;
        }
        this.notifyPropertyChange('display', this._display);
    }

    notifyCopied() {
        this._status = 'Copied';
        this.notifyPropertyChange('status', this._status);
        Utils.setTimeout(() => {
            this._statusOpacity = 1;
            this.notifyPropertyChange('statusOpacity', this._statusOpacity);
        }, 100);
        Utils.setTimeout(() => {
            this._status = '';
            this.notifyPropertyChange('status', this._status);
            this._statusOpacity = 0.0001;
            this.notifyPropertyChange('statusOpacity', this._statusOpacity);
        }, 2000);
    }

    private _applyPending() {
        const current = Number(this._display);
        if (null === this._pendingOperator) {
            this._accumulator = current;
            return;
        }
        switch (this._pendingOperator) {
            case '+': this._accumulator += current; break;
            case '-': this._accumulator -= current; break;
            case '×': this._accumulator *= current; break;
            case '÷': this._accumulator = current === 0 ? 0 : this._accumulator / current; break;
        }
        this._display = `${this._accumulator}`;
    }
}