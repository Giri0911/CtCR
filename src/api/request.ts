const configuredApiUrl = globalThis.process?.env?.NEXT_PUBLIC_API_URL;
const API_URL = (configuredApiUrl || "http://localhost:5000").replace(/\/$/, "");

export interface ApiRequestOptions extends Omit<RequestInit, "headers"> {
  headers?: Record<string, string>;
}

export async function request(path: string, options: ApiRequestOptions = {}): Promise<any> {
  const token =
    typeof sessionStorage !== "undefined"
      ? sessionStorage.getItem("campusxcompany.token")
      : null;

  let response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(options.headers || {})
      },
      ...options
    });
  } catch {
    throw new Error(
      "Unable to connect to the CampusXCompany API. Start the server with `cd server; npm start` and try again."
    );
  }

  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || "The server request failed.");
  return body;
}

export function storeToken<T extends { token?: unknown; email?: unknown }>(result: T): T {
  if (typeof result.token === "string" && typeof sessionStorage !== "undefined") {
    sessionStorage.setItem("campusxcompany.token", result.token);
    if (typeof result.email === "string") {
      sessionStorage.setItem("campusxcompany.email", result.email);
    }
  }
  return result;
}
