/*
 Managed identity proxy for Quotes API
 Proxies requests to the Quotes API using the Function App's managed identity for authentication.
*/


import { app } from '@azure/functions';
import { ManagedIdentityCredential } from '@azure/identity';
import { createGateway } from '../gateway.js';

function setting(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing app setting ${name}.`);
  return value;
}

// The Function App's system-assigned identity. The credential caches the
// token and renews it before it expires; there is no secret to store.
const credential = new ManagedIdentityCredential();
const scope = setting('QUOTES_API_SCOPE');

app.http('gateway', {
  route: '{*path}',
  methods: ['GET', 'HEAD', 'POST', 'DELETE'],
  // Public, like QuotesAPI itself. QuotesAPI checks the user's token.
  authLevel: 'anonymous',
  handler: createGateway({
    upstream: setting('QUOTES_API_URL'),
    getToken: async () => (await credential.getToken(scope)).token,
  }),
});
