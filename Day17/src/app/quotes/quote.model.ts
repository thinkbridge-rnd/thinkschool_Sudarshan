// Fields of GET /api/quotes used by the UI. The backend returns the Quote
// entity itself (camelCase), which also carries ownerId and ownerIssuer;
// the UI does not need them.
export interface Quote {
  id: number;
  author: string;
  text: string;
}

// Body of POST /api/quotes (QuotesApi CreateQuoteRequest record).
export interface CreateQuoteRequest {
  author: string;
  text: string;
}

// Limits the backend enforces. Author is nvarchar(100) in the database;
// a longer one would fail there with a 500, so the UI checks it first.
// Text has no length limit.
export const AUTHOR_MAX_LENGTH = 100;
