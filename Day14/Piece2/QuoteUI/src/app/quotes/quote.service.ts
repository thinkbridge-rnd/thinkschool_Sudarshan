import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { CreateQuoteRequest, Quote } from './quote.model';

@Injectable({ providedIn: 'root' })
export class QuoteService {
  private readonly http = inject(HttpClient);

  // Relative URL: in development the Angular dev server proxies /api to
  // http://localhost:5000 (see proxy.conf.json), because the API sends no
  // CORS headers.
  private readonly baseUrl = '/api/quotes';

  // GET /api/quotes?page=&size= -> JSON array ([] past the last page).
  getQuotes(page = 1, size = 10): Observable<Quote[]> {
    const params = new HttpParams().set('page', page).set('size', size);
    return this.http.get<Quote[]>(this.baseUrl, { params });
  }

  // GET /api/quotes/{id} -> one quote, or 404 with no body.
  getQuote(id: number): Observable<Quote> {
    return this.http.get<Quote>(`${this.baseUrl}/${id}`);
  }

  // POST /api/quotes -> 201 with the created quote. Needs a signed-in user;
  // authInterceptor adds the Bearer token.
  createQuote(request: CreateQuoteRequest): Observable<Quote> {
    return this.http.post<Quote>(this.baseUrl, request);
  }
}

// A readable message for a failed request.
export function describeHttpError(err: HttpErrorResponse): string {
  if (err.status === 0) {
    return 'Cannot reach the Quotes API. Is it running on localhost:5000?';
  }
  // 400 ValidationProblem: { errors: { page: ["..."], size: ["..."] } }
  const errors = err.error?.errors as Record<string, string[]> | undefined;
  if (err.status === 400 && errors) {
    return Object.values(errors).flat().join(' ');
  }
  return `The Quotes API returned an error (HTTP ${err.status}).`;
}
