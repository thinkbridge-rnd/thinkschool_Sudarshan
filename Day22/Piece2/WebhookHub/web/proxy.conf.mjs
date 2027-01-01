// Used only by "npm start". The browser sees the web app and the API as one
// origin, so CORS is not needed and the planned SameSite refresh cookie works.
// This is .mjs instead of .json because JSON cannot contain comments.
export default {
  // The port must match src/WebhookHub.Api/Properties/launchSettings.json.
  '/api': { target: 'http://localhost:5080' },
};
