import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Quote } from './quote.model';

@Injectable({ providedIn: 'root' })
export class QuoteService {
  private readonly http = inject(HttpClient);

  // Relative URL: in development the Angular dev server proxies /api to
  // http://localhost:5000 (see proxy.conf.json), because the API sends no
  // CORS headers.
  private readonly baseUrl = '/api/quotes';

  getQuotes(page = 1, size = 10): Observable<Quote[]> {
    const params = new HttpParams().set('page', page).set('size', size);
    return this.http.get<Quote[]>(this.baseUrl, { params });
  }
}
