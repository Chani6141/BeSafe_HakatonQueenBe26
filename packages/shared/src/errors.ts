import { z } from 'zod';

function createErrorSchema<
    Code extends string,
    Message extends string
>(code: Code, message: Message) {
    return z.object({
        error: z.object({
            code: z.literal(code),
            message: z.literal(message)
        }).strict()
    }).strict();
}

export const InvalidInputErrorSchema = createErrorSchema(
    'INVALID_INPUT',
    'Invalid request.'
);

export const UnauthenticatedErrorSchema = createErrorSchema(
    'UNAUTHENTICATED',
    'Authentication required.'
);

export const NotFoundErrorSchema = createErrorSchema(
    'NOT_FOUND',
    'Rule not found.'
);

export const InternalErrorSchema = createErrorSchema(
    'INTERNAL_ERROR',
    'Internal server error.'
);

export const ErrorResponseSchema = z.union([
    InvalidInputErrorSchema,
    UnauthenticatedErrorSchema,
    NotFoundErrorSchema,
    InternalErrorSchema
]);

export const ErrorSchemasByStatus = {
    400: InvalidInputErrorSchema,
    401: UnauthenticatedErrorSchema,
    404: NotFoundErrorSchema,
    500: InternalErrorSchema
} as const;

export type ErrorResponse =
    z.infer<typeof ErrorResponseSchema>;

export type ErrorStatus =
    keyof typeof ErrorSchemasByStatus;