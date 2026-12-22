import { createHash, timingSafeEqual } from 'node:crypto';

// SHA-256 always gives 32 bytes, so the comparison below never depends on how
// long the password is, and timingSafeEqual (which needs equal lengths) never throws.
function digest(value: string): Buffer {
    return createHash('sha256').update(value, 'utf8').digest();
}

export function createPasswordCheck(expectedPassword: string): (candidate: string) => boolean {
    const expected = digest(expectedPassword);

    return candidate => timingSafeEqual(digest(candidate), expected);
}
