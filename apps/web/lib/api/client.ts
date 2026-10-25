export const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000";

const WAKE_EVENT = "metis:api-status";
const WAKE_HINT_MS = 2_800;
const REQUEST_TIMEOUT_MS = 50_000;
const MAX_ATTEMPTS = 3;
const RETRYABLE_STATUS = new Set([502, 503, 504]);

export type ApiConnectionState = "waking" | "online" | "offline";

export class ApiUnavailableError extends Error {
  constructor(message = "The workspace is still starting up. Please try again in a moment.") {
    super(message);
    this.name = "ApiUnavailableError";
  }
}

function emitStatus(state: ApiConnectionState) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(WAKE_EVENT, { detail: { state } }));
}

export function subscribeToApiStatus(handler: (state: ApiConnectionState) => void) {
  if (typeof window === "undefined") return () => undefined;
  const listener = (event: Event) => {
    const state = (event as CustomEvent<{ state: ApiConnectionState }>).detail?.state;
    if (state) handler(state);
  };
  window.addEventListener(WAKE_EVENT, listener);
  return () => window.removeEventListener(WAKE_EVENT, listener);
}

let wakeTimer: ReturnType<typeof setTimeout> | null = null;
let inFlight = 0;

function beginRequest() {
  inFlight += 1;
  if (wakeTimer) return;
  wakeTimer = setTimeout(() => {
    wakeTimer = null;
    if (inFlight > 0) emitStatus("waking");
  }, WAKE_HINT_MS);
}

function finishRequest(state: ApiConnectionState) {
  inFlight = Math.max(0, inFlight - 1);
  if (inFlight > 0) return;
  if (wakeTimer) {
    clearTimeout(wakeTimer);
    wakeTimer = null;
  }
  emitStatus(state);
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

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

type BootPrefetch = {
  token?: string;
  projectId?: string;
  runId?: string;
  project?: Promise<unknown> | null;
  run?: Promise<unknown> | null;
  projectData?: unknown;
  runData?: unknown;
};

declare global {
  interface Window {
    __METIS_BOOT__?: BootPrefetch;
  }
}

/** Read workspace data the inline boot script has already resolved. */
export function getBootData<T>(kind: "project" | "run", id: string): T | null {
  if (typeof window === "undefined") return null;
  const boot = window.__METIS_BOOT__;
  if (!boot || !boot.token || boot.token !== getAccessToken()) return null;
  if (kind === "project" && boot.projectId === id && boot.projectData) {
    return boot.projectData as T;
  }
  if (kind === "run" && boot.runId === id && boot.runData) {
    return boot.runData as T;
  }
  return null;
}

/** Reuse the workspace request the inline boot script started before hydration. */
export function takeBootPrefetch<T>(kind: "project" | "run", id: string): Promise<T> | null {
  if (typeof window === "undefined") return null;
  const boot = window.__METIS_BOOT__;
  if (!boot || !boot.token || boot.token !== getAccessToken()) return null;
  if (kind === "project" && boot.projectId === id && boot.project) {
    const pending = boot.project as Promise<T>;
    boot.project = null;
    return pending;
  }
  if (kind === "run" && boot.runId === id && boot.run) {
    const pending = boot.run as Promise<T>;
    boot.run = null;
    return pending;
  }
  return null;
}

/**
 * Wake the API before the first interaction. Render's free tier sleeps after
 * 15 idle minutes, so we start the boot as soon as a visitor lands rather than
 * making the first click wait for it.
 */
export async function warmupApi(report = false): Promise<void> {
  if (typeof window === "undefined") return;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 90_000);
  try {
    const response = await fetch(`${API_BASE_URL}/health`, {
      cache: "no-store",
      signal: controller.signal,
    });
    if (report) emitStatus(response.ok ? "online" : "offline");
  } catch {
    // A failed background warm-up stays silent; explicit retries report back.
    if (report) emitStatus("offline");
  } finally {
    clearTimeout(timeout);
  }
}

async function requestWithRetry(url: string, options: RequestInit): Promise<Response> {
  let lastError: unknown = null;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    const external = options.signal;
    const onAbort = () => controller.abort();
    external?.addEventListener("abort", onAbort);

    let settled = false;
    const settle = (state: ApiConnectionState) => {
      if (settled) return;
      settled = true;
      finishRequest(state);
    };

    beginRequest();
    try {
      const response = await fetch(url, { ...options, signal: controller.signal });

      if (RETRYABLE_STATUS.has(response.status)) {
        if (attempt < MAX_ATTEMPTS) {
          settle("waking");
          await sleep(1_200 * attempt);
          continue;
        }
        settle("offline");
        throw new ApiUnavailableError();
      }

      settle("online");
      return response;
    } catch (error) {
      // A caller-cancelled request is not a connectivity failure.
      if (external?.aborted) {
        settle("online");
        throw error;
      }
      if (error instanceof ApiUnavailableError) {
        throw error;
      }
      lastError = error;
      if (attempt < MAX_ATTEMPTS) {
        settle("waking");
        await sleep(1_200 * attempt);
        continue;
      }
      settle("offline");
      throw new ApiUnavailableError();
    } finally {
      clearTimeout(timeout);
      external?.removeEventListener("abort", onAbort);
    }
  }

  throw lastError instanceof Error ? lastError : new ApiUnavailableError();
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

  const response = await requestWithRetry(url, {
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

  return requestWithRetry(url, { ...options, headers });
}
