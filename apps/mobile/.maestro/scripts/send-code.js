// Asks the local API to mail EMAIL a sign-in code, as the app's sign-in screen does. The code is
// then read with sign-in-code.js. API_URL and EMAIL come in from the flow.
const response = http.post(`${API_URL}/v1/identity/code`, {
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ email: EMAIL }),
});
if (response.status < 200 || response.status >= 300) {
  throw new Error(`No sign-in code requested for ${EMAIL}: HTTP ${response.status}`);
}
