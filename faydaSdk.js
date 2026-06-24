import * as WebBrowser from "expo-web-browser";

export async function loginWithFayda(config) {
  const { clientId, backendUrl, redirectUri } = config;

  const authEndpoint = "https://esignet.ida.fayda.et/authorize";
  const scope = "openid profile";
  const acrValues = "mosip:idp:acr:generated-code";

  const authUrl =
    `${authEndpoint}?client_id=${clientId}` +
    `&redirect_uri=${redirectUri}` +
    `&response_type=code&scope=${scope}` +
    `&state=abc123&nonce=xyz456` +
    `&acr_values=${acrValues}&claims_locales=en`;

  const result = await WebBrowser.openAuthSessionAsync(authUrl, redirectUri);

  if (result.type !== "success") {
    return null;
  }

  const code = result.url.split("code=")[1].split("&")[0];

  const response = await fetch(`${backendUrl}/exchange`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code: code }),
  });

  const data = await response.json();
  return data.user;
}