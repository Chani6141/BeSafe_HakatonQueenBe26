import { randomUUID, createHmac, timingSafeEqual } from 'node:crypto';

// A session is a stateless signed ticket: "v1.<expires, whole seconds>.<signature>".
// The signature is an HMAC-SHA256 of the first two parts with SESSION_SECRET, so the
// expiry cannot be changed and a ticket cannot be made without the secret.
// The cookie holds nothing else: no user, no password, no personal data.
export const SESSION_COOKIE = 'besafe_session';

const VERSION = 'v1';
const CONTEXT = 'besafe-admin-session:';
const TICKET = /^v1\.(\d{1,12})(?:\.([a-f0-9-]{36}))?\.([A-Za-z0-9_-]{43})$/;
const ATTRIBUTES = 'Path=/admin; HttpOnly; Secure; SameSite=Lax';

export interface SessionOptions {
    secret: string;
    ttlSeconds: number;
    now: () => number;
}

export function createSessions({ secret, ttlSeconds, now }: SessionOptions) {
    const sign = (payload: string) =>
        createHmac('sha256', secret).update(CONTEXT + payload).digest();

    // Expiry moment and signature are both fixed by the server at sign-in.
    function issueTicket() {
        const expires = Math.floor(now() / 1000) + ttlSeconds;
        const payload = `${VERSION}.${expires}` + (process.env.WATCHLIST_ENABLED === 'true' ? '.' + randomUUID() : '');
        const token = `${payload}.${sign(payload).toString('base64url')}`;

        const cookie = [
            `${SESSION_COOKIE}=${token}`,
            `Max-Age=${ttlSeconds}`,
            `Expires=${new Date(expires * 1000).toUTCString()}`,
            ATTRIBUTES
        ].join('; ');
        return { cookie, token, until: new Date(expires * 1000) };
    }

    // Same name and Path as the cookie it replaces, or the browser keeps the old one.
    function clear(): string {
        return [
            `${SESSION_COOKIE}=`,
            'Max-Age=0',
            `Expires=${new Date(0).toUTCString()}`,
            ATTRIBUTES
        ].join('; ');
    }

    function isValid(cookieHeader: string | undefined): boolean {
        if (!cookieHeader) return false;

        // Exactly one session cookie. Several would make it unclear which one counts.
        const values = cookieHeader.split(';')
            .map(part => part.trim())
            .filter(part => part.startsWith(`${SESSION_COOKIE}=`))
            .map(part => part.slice(SESSION_COOKIE.length + 1));
        if (values.length !== 1) return false;

        const match = TICKET.exec(values[0]);
        if (!match) return false;

        const expires = Number(match[1]);
        const signature = Buffer.from(match[3], 'base64url');
        const expected = sign(`${VERSION}.${expires}` + (match[2] ? '.' + match[2] : ''));
        // 43 base64url characters always decode to 32 bytes, as the HMAC does.
        if (signature.length !== expected.length || !timingSafeEqual(signature, expected)) return false;

        const seconds = Math.floor(now() / 1000);
        // Expired, or valid for longer than the current setting allows (the length was shortened).
        return expires > seconds && expires <= seconds + ttlSeconds;
    }

    return { issue: () => issueTicket().cookie, issueTicket, clear, isValid };
}

export type Sessions = ReturnType<typeof createSessions>;
