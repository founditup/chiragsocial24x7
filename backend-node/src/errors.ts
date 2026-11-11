import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify';

export class AppError extends Error {
  public constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export function errorHandler(error: Error, request: FastifyRequest, reply: FastifyReply): void {
  const appError = error instanceof AppError ? error : undefined;
  const nativeStatus = getNativeStatus(error);
  const statusCode = appError?.statusCode ?? (isFastifyValidationError(error) ? 400 : nativeStatus ?? 500);
  const code = appError?.code ?? codeForStatus(statusCode);

  if (statusCode >= 500 && (!appError || statusCode === 500)) {
    request.log.error({ err: error, requestId: request.id }, 'Request failed unexpectedly');
  } else if (statusCode >= 500) {
    request.log.warn(
      { code: appError?.code, statusCode, requestId: request.id },
      'Request failed because a dependency or feature is unavailable'
    );
  }

  reply.status(statusCode).send({
    error: {
      code,
      message: appError?.message ?? messageForStatus(statusCode),
      requestId: request.id
    }
  });
}

function getNativeStatus(error: Error): number | undefined {
  const statusCode = (error as FastifyError).statusCode;
  return typeof statusCode === 'number' && statusCode >= 400 && statusCode <= 599
    ? statusCode
    : undefined;
}

function codeForStatus(statusCode: number): string {
  if (statusCode === 400) return 'VALIDATION_ERROR';
  if (statusCode === 401) return 'UNAUTHORIZED';
  if (statusCode === 403) return 'FORBIDDEN';
  if (statusCode === 404) return 'NOT_FOUND';
  if (statusCode === 413) return 'PAYLOAD_TOO_LARGE';
  if (statusCode === 429) return 'RATE_LIMITED';
  return statusCode < 500 ? 'REQUEST_ERROR' : 'INTERNAL_ERROR';
}

function messageForStatus(statusCode: number): string {
  if (statusCode === 400) return 'Invalid request';
  if (statusCode === 401) return 'Authentication is required';
  if (statusCode === 403) return 'You do not have permission to perform this action';
  if (statusCode === 404) return 'Resource not found';
  if (statusCode === 413) return 'Request body is too large';
  if (statusCode === 429) return 'Too many requests. Please try again shortly.';
  return statusCode < 500 ? 'Request failed' : 'Internal server error';
}

function isFastifyValidationError(error: Error): error is FastifyError {
  return 'validation' in error;
}
