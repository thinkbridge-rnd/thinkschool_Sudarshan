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

// Body of POST /api/auth/register (QuotesApi RegisterUserRequest record).
export interface RegisterRequest {
  email: string;
  password: string;
}

// 201 response of POST /api/auth/register. No tokens: registering does not
// sign the user in.
export interface RegisterResponse {
  id: number;
  email: string;
}

// The API's limits (AuthEndpoints.cs).
export const EMAIL_MAX_LENGTH = 254;
export const PASSWORD_MIN_LENGTH = 8;
// A UI-only limit: the API sets no maximum, but it hashes passwords with
// bcrypt, which uses only the first 72 bytes and ignores the rest.
export const PASSWORD_MAX_BYTES = 72;

// What the UI keeps in memory while a user is signed in.
export interface AuthSession {
  email: string;
  accessToken: string;
  expiresAt: number; // Epoch milliseconds, from Date.now().
}
