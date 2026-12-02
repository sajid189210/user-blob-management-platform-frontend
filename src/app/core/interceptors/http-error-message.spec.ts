import { HttpErrorResponse } from '@angular/common/http';
import { getHttpErrorMessage } from './http-error-message';

describe('getHttpErrorMessage', () => {
  it('explains network failures without exposing browser error text', () => {
    const error = new HttpErrorResponse({ status: 0, statusText: 'Unknown Error' });

    expect(getHttpErrorMessage(error)).toBe('Unable to connect. Check your internet connection and try again.');
  });

  it('uses a safe server message for client errors', () => {
    const error = new HttpErrorResponse({
      status: 400,
      error: { message: 'Enter a valid email address.' },
    });

    expect(getHttpErrorMessage(error)).toBe('Enter a valid email address.');
  });

  it('includes field-level validation details', () => {
    const error = new HttpErrorResponse({
      status: 400,
      error: {
        message: 'Please check the highlighted fields and try again.',
        errors: { email: ['Enter a valid email address.'] },
      },
    });

    expect(getHttpErrorMessage(error)).toBe(
      'Please check the highlighted fields and try again. Enter a valid email address.',
    );
  });

  it('does not expose server details from internal errors', () => {
    const error = new HttpErrorResponse({
      status: 500,
      error: { message: 'MongoServerError: connection string leaked' },
    });

    expect(getHttpErrorMessage(error)).toBe('Something went wrong. Please try again later.');
  });

  it('uses a friendly fallback for unknown server statuses', () => {
    const error = new HttpErrorResponse({ status: 599 });

    expect(getHttpErrorMessage(error)).toBe('The service is temporarily unavailable. Please try again.');
  });
});
