import os from 'node:os';

const POLLING_DELAY = 2000;
/** The networks of virtual machines and containers. */
const VIRTUAL = /^(vEthernet|VirtualBox|VMware|vmnet|vboxnet|virbr|docker|veth|br-)/i;

export const connectionType = { none: 0, wifi: 1, mobile: 2, ethernet: 3, bluetooth: 4, vpn: 5 };

/** What the name of a network tells, by order of preference. */
const NAMES = [
    [connectionType.wifi, /wi-?fi|wlan|wireless|^wl/i],
    [connectionType.mobile, /^wwan|^ww|cellular|mobile/i],
    [connectionType.bluetooth, /bluetooth|^bnep/i],
    [connectionType.vpn, /vpn|^(tun|tap|utun|ppp|wg)|wireguard|tailscale/i],
];
const PREFERENCES = [connectionType.ethernet, ...NAMES.map(([type]) => type)];

let timer = null;

const isLinkLocal = (address) => /^(fe80:|169\.254\.)/i.test(address);

/** The type of the network in use, among `connectionType`. It does not tell whether the Internet answers. */
export function getConnectionType() {
    const names = Object.entries(os.networkInterfaces())
        .filter(([name, addresses]) => !VIRTUAL.test(name) && addresses.some(({ internal, address }) => !internal && !isLinkLocal(address)))
        .map(([name]) => name);
    const types = names.map((name) => NAMES.find(([, pattern]) => pattern.test(name))?.[0] ?? connectionType.ethernet);
    return PREFERENCES.find((type) => types.includes(type)) ?? connectionType.none;
}

/** Calls a function with the new type, each time it changes. It replaces the previous one. */
export function startMonitoring(callback) {
    stopMonitoring();
    let current = getConnectionType();
    timer = setInterval(() => {
        const type = getConnectionType();
        if (type === current) return;
        current = type;
        callback(type);
    }, POLLING_DELAY);
    timer.unref();
}

export function stopMonitoring() {
    clearInterval(timer);
}
