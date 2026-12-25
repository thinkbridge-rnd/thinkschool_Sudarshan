import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AuthService } from '../../auth/auth.service';
import { API_BASE_URL } from './base-url.interceptor';
import { apiInterceptors } from './index';

describe('baseUrlInterceptor', () => {
  let http: HttpTestingController;
  let client: HttpClient;

  function setUp(baseUrl: string): void {
    TestBed.configureTestingModule({
      providers: [
        { provide: API_BASE_URL, useValue: baseUrl },
        provideHttpClient(withInterceptors(apiInterceptors)),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    client = TestBed.inject(HttpClient);
  }

  afterEach(() => http.verify());

  it('sends /api requests to the gateway with the user token', () => {
    setUp('https://gateway.example');
    const auth = TestBed.inject(AuthService);
    auth.login({ email: 'reader@example.com', password: 'secret' }).subscribe();
    http
      .expectOne('https://gateway.example/api/auth/login')
      .flush({ access_token: 'token-1', refresh_token: 'r', expires_in: 900 });

    client.get('/api/quotes', { params: { page: 2 } }).subscribe();
    const req = http.expectOne('https://gateway.example/api/quotes?page=2');
    expect(req.request.headers.get('Authorization')).toBe('Bearer token-1');
    auth.logout();
  });

  it('leaves other URLs alone, and /api too when no base URL is set', () => {
    setUp('https://gateway.example');
    client.get('https://example.com/api/data').subscribe();
    http.expectOne('https://example.com/api/data');
    http.verify();

    TestBed.resetTestingModule();
    setUp('');
    client.get('/api/quotes').subscribe();
    http.expectOne('/api/quotes');
  });
});
