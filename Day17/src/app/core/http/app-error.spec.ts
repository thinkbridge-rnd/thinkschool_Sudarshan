import { HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { AppError, toAppError } from './app-error';

// Bodies below are the ones QuotesApi actually sends, as recorded by the
// backend characterization tests (QuoteListCharacterizationTests).
const problemJson = new HttpHeaders({ 'Content-Type': 'application/problem+json' });

function httpError(status: number, error: unknown, headers = problemJson): HttpErrorResponse {
  return new HttpErrorResponse({ status, error, headers, url: '/api/quotes' });
}

describe('toAppError', () => {
  it('maps ValidationProblemDetails, keeping every field error', () => {
    const error = toAppError(
      httpError(400, {
        type: 'https://tools.ietf.org/html/rfc9110#section-15.5.1',
        title: 'One or more validation errors occurred.',
        status: 400,
        errors: {
          page: ['Page must be at least 1.'],
          size: ['Size must be between 1 and 100.'],
        },
      }),
    );

    expect(error).toBeInstanceOf(AppError);
    expect(error.kind).toBe('validation');
    expect(error.status).toBe(400);
    expect(error.fieldErrors).toEqual({
      page: ['Page must be at least 1.'],
      size: ['Size must be between 1 and 100.'],
    });
    // Without fields on screen, the messages themselves are the best text.
    expect(error.message).toBe('Page must be at least 1. Size must be between 1 and 100.');
    expect(error.problem?.title).toBe('One or more validation errors occurred.');
  });

  it('normalizes field keys to camelCase and merges duplicates', () => {
    const error = toAppError(
      httpError(400, { errors: { Author: ['Author is required.'], author: ['Too long.'] } }),
    );

    expect(error.fieldErrors).toEqual({ author: ['Author is required.', 'Too long.'] });
  });

  it('lists messages for fields a screen does not show', () => {
    const error = toAppError(
      httpError(400, {
        title: 'One or more validation errors occurred.',
        errors: { text: ['Quote text is required.'], source: ['Source is required.'] },
      }),
    );

    expect(error.messagesExcept(['author', 'text'])).toEqual(['Source is required.']);
  });

  it('maps the 500 ProblemDetails without showing server internals', () => {
    const error = toAppError(
      httpError(500, {
        title: 'Internal Server Error',
        status: 500,
        detail: 'An unexpected error occurred.',
        instance: '/api/quotes',
      }),
    );

    expect(error.kind).toBe('server');
    expect(error.message).toBe('The server ran into a problem. Please try again in a moment.');
    expect(error.problem?.instance).toBe('/api/quotes');
  });

  it('uses detail, then title, of a 4xx ProblemDetails', () => {
    expect(toAppError(httpError(409, { title: 'Conflict', detail: 'Name already used.' })).message).toBe(
      'Name already used.',
    );
    expect(toAppError(httpError(404, { title: 'Quote not found' })).message).toBe('Quote not found');
  });

  it('uses a plain JSON-string body (auth endpoints) as the message', () => {
    const error = toAppError(httpError(400, 'Email and password are required.'));

    expect(error.kind).toBe('bad-request');
    expect(error.message).toBe('Email and password are required.');
  });

  it('gives an empty-body 400 (e.g. page=abc) a readable message', () => {
    const error = toAppError(httpError(400, null, new HttpHeaders()));

    expect(error.kind).toBe('bad-request');
    expect(error.message).toBe('The request was not valid.');
    expect(error.fieldErrors).toEqual({});
  });

  it.each([
    [0, 'network', 'Cannot reach the server. Check your connection and try again.'],
    [401, 'unauthorized', 'Please sign in to continue.'],
    [403, 'forbidden', 'You do not have permission to do that.'],
    [404, 'not-found', 'That item could not be found.'],
    [503, 'server', 'The server ran into a problem. Please try again in a moment.'],
    [418, 'unknown', 'Something went wrong. Please try again.'],
  ] as const)('maps empty-body status %i to kind %s', (status, kind, message) => {
    const error = toAppError(httpError(status, null, new HttpHeaders()));

    expect(error.kind).toBe(kind);
    expect(error.message).toBe(message);
  });

  it('returns an AppError unchanged and wraps non-HTTP errors', () => {
    const original = new AppError('forbidden', 403, 'No.');
    expect(toAppError(original)).toBe(original);

    const wrapped = toAppError(new TypeError('x is undefined'));
    expect(wrapped.kind).toBe('unknown');
    expect(wrapped.message).toBe('Something went wrong. Please try again.');
  });
});
