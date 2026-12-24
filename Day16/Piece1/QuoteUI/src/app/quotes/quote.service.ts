import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { CreateQuoteRequest, Quote } from './quote.model';

// Failed calls error with an AppError (core/http): errorInterceptor maps
// every HttpErrorResponse, after retryInterceptor has retried transient GET
// failures.
@Injectable({ providedIn: 'root' })
export class QuoteService {
  private readonly http = inject(HttpClient);

  // Relative URL: in development the Angular dev server proxies /api to
  // http://localhost:5000 (see proxy.conf.json), because the API sends no
  // CORS headers.
  private readonly baseUrl = '/api/quotes';

  // GET /api/quotes?search=&page=&size= -> JSON array ([] past the last page).
  // search (optional): case-insensitive "contains" match on author OR text,
  // applied before paging, ordered by id. %, _ and [ match literally. The
  // API treats a blank term as "no filter", so it is left out of the URL.
  getQuotes(page = 1, size = 10, search = ''): Observable<Quote[]> {
    let params = new HttpParams().set('page', page).set('size', size);
    const term = search.trim();
    if (term) {
      params = params.set('search', term);
    }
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
