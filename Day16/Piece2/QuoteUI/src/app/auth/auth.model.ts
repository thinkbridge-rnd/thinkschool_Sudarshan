// Body of POST /api/auth/login (QuotesApi LoginRequest record).
export interface LoginRequest {
  email: string;
  password: string;
}

// 200 response of POST /api/auth/login. The API writes these keys in
// snake_case. expires_in is the access-token lifetime in seconds (900 now).
// refresh_token is not used: refresh tokens are out of scope for now.
export interface LoginResponse {
  access_token: string;
  refresh_token: string;
  expires_in: number;
}

// What the UI keeps in memory while a user is signed in.
export interface AuthSession {
  email: string;
  accessToken: string;
  expiresAt: number; // Epoch milliseconds, from Date.now().
}
