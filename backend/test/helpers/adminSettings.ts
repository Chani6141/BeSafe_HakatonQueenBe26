// Synthetic values for tests. They are not read from any .env file and are not real.
export const testPassword = 'synthetic-team-password';
export const testSecret = 's3cret-'.repeat(6);

export const adminSettings = {
    ADMIN_PASSWORD: testPassword,
    SESSION_SECRET: testSecret,
    SESSION_TTL_HOURS: 8
};
