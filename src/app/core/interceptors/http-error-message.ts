import { HttpErrorResponse } from '@angular/common/http';

const STATUS_MESSAGES: Record<number, string> = {
  400: 'Please check your information and try again.',
  401: 'Your session has expired. Please sign in again.',
  403: 'You do not have permission to do that.',
  404: 'The requested item could not be found.',
  408: 'The request took too long. Please try again.',
  409: 'This item already exists.',
  413: 'The uploaded file is too large.',
  415: 'This file type is not supported.',
  422: 'Please check the information you entered.',
  429: 'Too many requests. Please wait a moment and try again.',
  500: 'Something went wrong. Please try again later.',
  502: 'The service is temporarily unavailable. Please try again.',
  503: 'The service is temporarily unavailable. Please try again.',
  504: 'The service took too long to respond. Please try again.',
};

const GENERIC_ERROR_MESSAGE = 'We could not complete your request. Please try again.';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function getHttpErrorMessage(error: unknown): string {
  if (!(error instanceof HttpErrorResponse)) {
    return GENERIC_ERROR_MESSAGE;
  }

  if (error.status === 0) {
    return 'Unable to connect. Check your internet connection and try again.';
  }

  if (error.status >= 500) {
    return STATUS_MESSAGES[error.status] ?? 'The service is temporarily unavailable. Please try again.';
  }

  const responseBody: unknown = error.error;
  const serverMessage = isRecord(responseBody) ? responseBody['message'] : undefined;
  if (typeof serverMessage === 'string' && serverMessage.trim()) {
    const fieldErrors = isRecord(responseBody) && isRecord(responseBody['errors'])
      ? Object.values(responseBody['errors']).flatMap((messages) => {
        if (typeof messages === 'string') {
          return [messages];
        }
        if (!Array.isArray(messages)) {
          return [];
        }
        return messages.filter((message): message is string => typeof message === 'string');
      })
      : [];
    const uniqueFieldErrors = [...new Set(fieldErrors)];
    return uniqueFieldErrors.length
      ? `${serverMessage} ${uniqueFieldErrors.join(' ')}`
      : serverMessage;
  }

  return STATUS_MESSAGES[error.status] ?? GENERIC_ERROR_MESSAGE;
}
