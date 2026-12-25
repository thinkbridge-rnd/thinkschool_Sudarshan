# Deployment

```
Browser -> Azure Static Web Apps (Free): the Angular build
   \-----> gateway/ (Azure Function, managed identity) -> QuotesAPI -> Azure SQL
```

- **Site:** https://mango-bush-05c169900.8.azurestaticapps.net
- **Gateway:** https://func-quotes-gateway-5317.azurewebsites.net
- **Resource group:** `rg-quotes-ui`. QuotesAPI is in `rg-quote-api-env-21`.

## Tokens

| Header | Set by | Proves |
|---|---|---|
| `Authorization` | The UI, after sign-in | Who the user is |
| `X-Gateway-Authorization` | The gateway, with its managed identity | The call came through the gateway |

The gateway always sets `X-Gateway-Authorization` itself; a value sent by a client is dropped. QuotesAPI checks it when `Gateway__Required` is `true`.

## CI/CD

`.github/workflows/deploy.yml` tests and builds every pull request. A push to `main` also deploys, then runs a smoke test and Lighthouse (performance must be at least 95).

GitHub signs in to Azure with OIDC as `id-quotesui-deploy`, which is trusted only for the `main` branch of this repository. No secret is stored: the repository variables are IDs, and the Static Web Apps token is read during the run.

## Custom domain

1. Add a CNAME record pointing to `mango-bush-05c169900.8.azurestaticapps.net`.
2. `az staticwebapp hostname set -n swa-quotes-ui -g rg-quotes-ui --hostname <domain>`
3. `az functionapp cors add -n func-quotes-gateway-5317 -g rg-quotes-ui --allowed-origins https://<domain>`

## Rollback

- **UI or gateway:** revert the commit on `main`.
- **Gateway check:** `az containerapp update -n quotes-api -g rg-quote-api-env-21 --set-env-vars Gateway__Required=false`

Do not run `azd up` or `azd provision` in QuotesAPI: its Bicep still holds the old SQLite connection string.
