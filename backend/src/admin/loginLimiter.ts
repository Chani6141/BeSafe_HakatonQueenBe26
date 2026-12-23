import { isIPv6 } from 'node:net';

// Failed sign-ins are counted per client address. After MAX_FAILURES wrong passwords
// the address is refused until its window ends, even with the right password.
// The window starts at the first failure and is not extended by later attempts.
export const LOGIN_MAX_FAILURES = 5;
export const LOGIN_WINDOW_MS = 15 * 60 * 1000;
// Upper bound on remembered addresses, so the limiter can never grow without limit.
export const LOGIN_MAX_TRACKED = 10_000;

export interface LimiterOptions {
    now: () => number;
    maxFailures?: number;
    windowMs?: number;
    maxTracked?: number;
}

interface Entry {
    failures: number;
    resetAt: number;
}

// Turns the address Express reports (req.ip) into the key we count by.
// IPv4-mapped IPv6 is treated as IPv4. An IPv6 client usually controls a whole /64,
// so only its first 64 bits count, or rotating addresses would bypass the limit.
export function clientKey(ip: string | undefined): string {
    if (!ip) return 'unknown';

    let address = ip.split('%')[0].toLowerCase();
    if (address.startsWith('::ffff:') && !isIPv6(address.slice(7))) address = address.slice(7);
    if (!isIPv6(address)) return address;

    const [head, tail = ''] = address.split('::');
    const first = head ? head.split(':') : [];
    const last = address.includes('::') && tail ? tail.split(':') : [];
    const groups = address.includes('::')
        ? [...first, ...Array<string>(8 - first.length - last.length).fill('0'), ...last]
        : first;

    return `v6:${groups.slice(0, 4).map(group => group.padStart(4, '0')).join(':')}`;
}

export function createLoginLimiter({
    now,
    maxFailures = LOGIN_MAX_FAILURES,
    windowMs = LOGIN_WINDOW_MS,
    maxTracked = LOGIN_MAX_TRACKED
}: LimiterOptions) {
    // Every entry lives exactly windowMs from its creation and is never re-inserted, so
    // the Map's insertion order is also its expiry order. Cleanup only looks at the front.
    const entries = new Map<string, Entry>();

    const secondsLeft = (entry: Entry) => Math.max(1, Math.ceil((entry.resetAt - now()) / 1000));
    // The expiry check also covers a clock that moved backwards and left an old entry behind.
    const isLocked = (entry: Entry) => entry.failures >= maxFailures && entry.resetAt > now();

    function purge() {
        const moment = now();
        for (const [key, entry] of entries) {
            if (entry.resetAt > moment) break;
            entries.delete(key);
        }
    }

    return {
        // Seconds to wait before this address may try again, or 0 when it may try now.
        check(key: string): number {
            purge();
            const entry = entries.get(key);

            return entry && isLocked(entry) ? secondsLeft(entry) : 0;
        },

        // Record a wrong password. Returns the wait in seconds if the address is now locked, else 0.
        fail(key: string): number {
            purge();
            let entry = entries.get(key);

            if (!entry) {
                if (entries.size >= maxTracked) {
                    // Full of unexpired addresses: forget the one that expires first.
                    entries.delete(entries.keys().next().value as string);
                }
                entry = { failures: 0, resetAt: now() + windowMs };
                entries.set(key, entry);
            }
            entry.failures += 1;

            return isLocked(entry) ? secondsLeft(entry) : 0;
        },

        // A correct password clears the address's failures.
        succeed(key: string) {
            entries.delete(key);
        },

        // For tests: how many addresses are remembered right now.
        tracked(): number {
            return entries.size;
        }
    };
}
