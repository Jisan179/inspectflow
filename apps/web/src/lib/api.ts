/** Public URLs for widget embeds. Dashboard requests go through a same-origin gateway. */
export const API_URL = (
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:5001"
).replace(/\/+$/, "");
export const WEB_URL = (
  process.env.NEXT_PUBLIC_WEB_URL ?? "http://localhost:3000"
).replace(/\/+$/, "");
const gateway = "/api/inspectflow";

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

let refreshing: Promise<boolean> | null = null;
function refreshSession() {
  refreshing ??= fetch(gateway + "/auth/refresh", {
    method: "POST",
    cache: "no-store",
  })
    .then((response) => {
      if (response.status === 401) return false;
      if (!response.ok)
        throw new ApiError(
          "Unable to refresh the session. Please retry.",
          response.status,
        );
      return true;
    })
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

export async function api<T = any>(
  path: string,
  options: { method?: string; body?: unknown; auth?: boolean } = {},
): Promise<T> {
  const doRequest = () =>
    fetch(gateway + path, {
      method: options.method ?? "GET",
      headers:
        options.body === undefined
          ? {}
          : { "Content-Type": "application/json" },
      body:
        options.body === undefined ? undefined : JSON.stringify(options.body),
      cache: "no-store",
    });
  let response: Response;
  try {
    response = await doRequest();
    if (
      response.status === 401 &&
      options.auth !== false &&
      (await refreshSession())
    )
      response = await doRequest();
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(
      "Cannot reach the server. Please retry in a few seconds.",
      0,
    );
  }

  if (
    response.status === 401 &&
    options.auth !== false &&
    typeof window !== "undefined" &&
    (location.pathname === "/app" || location.pathname.startsWith("/app/"))
  ) {
    location.replace("/login");
  }
  if (response.status === 204) return undefined as T;
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const message = Array.isArray(data?.message)
      ? data.message.join(", ")
      : data?.message;
    throw new ApiError(
      response.status === 429
        ? "Too many requests right now. Wait a minute, then try again."
        : message || "Request failed (" + response.status + ")",
      response.status,
    );
  }
  return data as T;
}

export const fetcher = <T = any>(path: string) => api<T>(path);
