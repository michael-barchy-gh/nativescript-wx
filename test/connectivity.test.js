import assert from 'node:assert/strict';
import os from 'node:os';
import { test } from 'node:test';
import { Connectivity } from '../src/index.js';

const { connectionType, getConnectionType, startMonitoring, stopMonitoring } = Connectivity;
const address = (text, internal = false) => [{ address: text, internal }];

test('The type of the connection comes from the networks', (context) => {
    let networks = {};
    context.mock.method(os, 'networkInterfaces', () => networks);
    const check = (names, type) => {
        networks = { lo: address('127.0.0.1', true), ...Object.fromEntries(names.map((name) => [name, address('192.168.1.2')])) };
        assert.equal(getConnectionType(), type, names.join());
    };
    check([], connectionType.none);
    check(['vEthernet (WSL)', 'docker0'], connectionType.none);
    check(['Wi-Fi'], connectionType.wifi);
    check(['wlp3s0', 'Ethernet 2'], connectionType.ethernet);
    check(['tun0'], connectionType.vpn);
    networks = { 'Ethernet': [...address('fe80::1'), ...address('169.254.3.4')] };
    assert.equal(getConnectionType(), connectionType.none);
});

test('startMonitoring() only tells the changes', (context) => {
    let networks = {};
    context.mock.method(os, 'networkInterfaces', () => networks);
    context.mock.timers.enable({ apis: ['setInterval'] });
    const types = [];
    startMonitoring((type) => types.push(type));
    context.mock.timers.tick(4000);
    networks = { wlan0: address('10.0.0.2') };
    context.mock.timers.tick(4000);
    networks = {};
    context.mock.timers.tick(2000);
    stopMonitoring();
    networks = { wlan0: address('10.0.0.2') };
    context.mock.timers.tick(4000);
    assert.deepEqual(types, [connectionType.wifi, connectionType.none]);
});
