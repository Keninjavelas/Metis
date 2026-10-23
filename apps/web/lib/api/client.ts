export const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000";

/** Get the current access token from localStorage. */
function getAccessToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const saved = localStorage.getItem("metis_auth");
    if (saved) {
      const parsed = JSON.parse(saved);
      return parsed.access_token ?? null;
    }
  } catch {
    // ignore
  }
  return null;
}

export async function fetchClient(endpoint: string, options: RequestInit = {}) {
  const url = `${API_BASE_URL}${endpoint}`;

  const headers = new Headers(options.headers || {});

  // Attach JWT Bearer token if available
  const token = getAccessToken();
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  // String bodies default to JSON; fetch would otherwise label them text/plain,
  // which FastAPI rejects with a 422 before validation runs.
  if (typeof options.body === "string" && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(url, {
    ...options,
    headers,
  });

  // Handle 401 by clearing stale auth
  if (response.status === 401) {
    if (typeof window !== "undefined") {
      localStorage.removeItem("metis_auth");
      // Redirect to login if not already there
      if (!window.location.pathname.startsWith("/login")) {
        window.location.href = "/login";
      }
    }
  }

  if (!response.ok) {
    let errorData;
    try {
      errorData = await response.json();
    } catch {
      errorData = { detail: "Unknown error occurred" };
    }
    const detail = errorData?.detail;
    const message =
      typeof detail === "string"
        ? detail
        : Array.isArray(detail)
          ? detail.map((item) => item?.msg ?? JSON.stringify(item)).join("; ")
          : `API Error: ${response.status}`;
    throw new Error(message);
  }

  if (response.status === 204) {
    return null;
  }

  const contentType = response.headers.get("content-type") || "";
  if (!contentType.includes("application/json")) {
    return response.text();
  }

  return response.json();
}

/** Authenticated fetch that returns a Bearer token in the Authorization header. */
export async function authenticatedFetch(
  endpoint: string,
  options: RequestInit = {}
): Promise<Response> {
  const url = `${API_BASE_URL}${endpoint}`;
  const headers = new Headers(options.headers || {});

  const token = getAccessToken();
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  return fetch(url, { ...options, headers });
}
