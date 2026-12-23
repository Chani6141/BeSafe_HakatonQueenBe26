import type { ErrorRequestHandler } from 'express';

const errors = {
    400: {
        code: 'INVALID_INPUT',
        message: 'Invalid request.'
    },
    401: {
        code: 'UNAUTHENTICATED',
        message: 'Authentication required.'
    },
    403: { code: 'FORBIDDEN', message: 'Access denied.' },
    404: {
        code: 'NOT_FOUND',
        message: 'Rule not found.'
    },
    500: {
        code: 'INTERNAL_ERROR',
        message: 'Internal server error.'
    }
};

export class ApiError extends Error {
    constructor(public readonly status: keyof typeof errors) {
        super(errors[status].message);
        this.name = 'ApiError';
    }
}

export const errorHandler: ErrorRequestHandler = (
    err,
    req,
    res,
    next
) => {
    if (res.headersSent) {
        return next(err);
    }

    let status: keyof typeof errors = 500;

    if (err instanceof ApiError) {
        status = err.status;
    } else if (
        err?.type === 'entity.parse.failed' ||
        err?.type === 'entity.too.large'
    ) {
        status = 400;
    }

    res.status(status).json({
        error: errors[status]
    });
};