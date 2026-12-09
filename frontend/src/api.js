export const API_BASE = (import.meta.env?.VITE_API_URL || "").replace(/\/$/, "");

const messages = {
  401: "Please sign in to continue.", 403: "Your account cannot access this action.",
  404: "This profile could not be found.",
  409: "A profile already exists or this public slug is taken. Reload or choose another slug.",
  422: "Check your entries. Publishing requires a country, city and short description. Use HTTPS image URLs and a valid public email.",
  503: "The service is temporarily unavailable. Please try again."
};

// Only a short, known-format code is read from an error body; the server's
// own wording is never shown. Callers map codes/statuses to their own text.
async function errorCode(response) {
  try {
    const code = (await response.json())?.detail?.code;
    return typeof code === "string" && /^[a-z_]{1,40}$/.test(code) ? code : undefined;
  } catch { return undefined; }
}

export async function api(path, { method = "GET", body, signal, errors } = {}) {
  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method, credentials: "include", signal,
      headers: body === undefined ? {} : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
  } catch (error) {
    if (error.name === "AbortError") throw error;
    throw new Error("Unable to reach TexTech. Please check your connection and try again.");
  }
  if (!response.ok) {
    const code = await errorCode(response);
    const error = new Error(errors?.[code] || errors?.[response.status] || messages[response.status]
      || "The request could not be completed. Please try again.");
    error.status = response.status;
    error.code = code;
    if (response.status === 401) globalThis.window?.dispatchEvent(new Event("textech:session-expired"));
    throw error;
  }
  try {
    const data = await response.json();
    if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("Invalid response");
    return data;
  }
  catch { throw new Error("The server returned an unexpected response."); }
}
