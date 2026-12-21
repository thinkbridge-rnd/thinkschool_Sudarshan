// Fields of GET /api/quotes used by the UI. The backend returns the Quote
// entity itself (camelCase), which also carries ownerId and ownerIssuer;
// the UI does not need them.
export interface Quote {
  id: number;
  author: string;
  text: string;
}
