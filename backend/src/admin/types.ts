// What the admin routes need from the database. Both are injected, as in
// registerReports, so tests can use PGlite and production uses Prisma.
// Only static SQL is passed in; every request value is a separate parameter.
export type Query = (sql: string, params: unknown[]) => Promise<unknown[]>;

// Everything inside `work` shares one database transaction: it commits when
// `work` resolves and rolls back when it throws.
export type Transaction = <T>(work: (query: Query) => Promise<T>) => Promise<T>;

// The part of the server configuration the admin routes read.
export interface AdminConfig {
    ADMIN_PASSWORD: string;
    SESSION_SECRET: string;
    SESSION_TTL_HOURS: number;
}

export interface AdminDeps {
    demoReview?: boolean;
    config: AdminConfig;
    // Milliseconds since the epoch. Tests replace it to move time forward.
    now?: () => number;
    query: Query;
    transaction: Transaction;
    // From registerExtensionRoutes. Await it after an edit has been committed.
    reloadRules: () => Promise<unknown>;
}
