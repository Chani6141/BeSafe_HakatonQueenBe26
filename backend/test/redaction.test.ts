import assert from 'node:assert/strict';
import { test } from 'node:test';
import { redactPersonalInfo } from '../src/redaction';

const mask = '[REDACTED]';

test('masks Israeli mobile and landline numbers in Hebrew text', () => {
    for (const phone of [
        '0501234567', '050-1234567', '050 123 4567', '03-1234567',
        '(02) 123-4567', '+972501234567', '+972-50-1234567', '+972 (0)50 1234567'
    ]) {
        assert.equal(redactPersonalInfo('טלפון: ' + phone + '!'), 'טלפון: [REDACTED]!');
    }
});

test('masks international numbers, Unicode digits and RTL separators', () => {
    for (const phone of [
        '+1 (202) 555-0123', '0044 20 7946 0958', '+33.1.23.45.67.89',
        '050\u200f-\u200e123\u00a04567', '٠٥٠-١٢٣٤٥٦٧', '050‑123‑4567',
        '+\u2066972\u2069 50 1234567'
    ]) {
        assert.equal(redactPersonalInfo(phone), mask);
    }
});

test('masks entire email addresses before handles and keeps punctuation', () => {
    assert.equal(redactPersonalInfo('demo!tag@example.org'), mask);
    assert.equal(
        redactPersonalInfo('Mail demo.user+tag@example.co.il, or second@example.com.'),
        'Mail [REDACTED], or [REDACTED].'
    );
});

test('masks handles including dots, underscores and digits', () => {
    assert.equal(redactPersonalInfo('@.demo_user'), mask);
    assert.equal(redactPersonalInfo('את מטומטמת @demo'), 'את מטומטמת [REDACTED]');
    assert.equal(redactPersonalInfo('(@demo.user_2), @user_1.'), '([REDACTED]), [REDACTED].');
});

test('masks all contact types across lines without changing surrounding text', () => {
    const message = 'פנו ל־@demo או demo@example.org\n📞 050-1234567, +1 202-555-0123!';
    const expected = 'פנו ל־[REDACTED] או [REDACTED]\n📞 [REDACTED], [REDACTED]!';
    assert.equal(redactPersonalInfo(message), expected);
    assert.equal(redactPersonalInfo(expected), expected);
});

test('preserves parentheses that surround a complete phone number', () => {
    assert.equal(redactPersonalInfo('(050-1234567)'), '([REDACTED])');
});

test('masks a complete number spanning the future excerpt boundary', () => {
    const prefix = 'א'.repeat(195);
    assert.equal(redactPersonalInfo(prefix + '050-1234567 סוף'), prefix + mask + ' סוף');
});

test('preserves ordinary bilingual text, short numbers, emoji and whitespace', () => {
    const text = '  שלום 🙂\nMeet at 12:30, room 456.  ';
    assert.equal(redactPersonalInfo(text), text);
});

test('masks contacts split by directional marks, invisible separators or line breaks', () => {
    for (const contact of [
        '050-123\r\n4567', 'test\u200f@example.com', 'a@ex\u200bample.org',
        '@de\u200bmo', '@\u200demo', 'user\u2066@example.com\u2069'
    ]) {
        assert.equal(redactPersonalInfo(contact), mask);
    }
    assert.equal(redactPersonalInfo('👩‍💻 @dana_123 call 050-1234567'), '👩‍💻 [REDACTED] call [REDACTED]');
});
