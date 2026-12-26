import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ACCESS_COOKIE, REFRESH_COOKIE } from "@/lib/session-cookies";

const upstreamSession = z.object({
  accessToken: z.string().min(1),
  refreshToken: z.string().min(1),
  accessTokenExpiresAt: z.iso.datetime(),
  refreshTokenExpiresAt: z.iso.datetime(),
  user: z.object({ id: z.string(), name: z.string(), email: z.string() }),
});

const modules = new Set(["projects", "tickets", "builds", "comments", "users", "me"]);
const noStore = { "Cache-Control": "no-store" };
type Context = { params: Promise<{ segments: string[] }> };

function protocol(req: NextRequest) {
  return (
    req.headers.get("x-forwarded-proto")?.split(",")[0].trim() ??
    req.nextUrl.protocol.slice(0, -1)
  );
}

function failure(status: number, message: string) {
  return NextResponse.json(
    { success: false, statusCode: status, message },
    { status, headers: noStore },
  );
}

function writeCookies(
  req: NextRequest,
  res: NextResponse,
  session?: z.infer<typeof upstreamSession>,
) {
  const policy = {
    httpOnly: true,
    secure: protocol(req) === "https",
    sameSite: "lax" as const,
    path: "/",
  };
  const lifetime = (expiry?: string) =>
    expiry
      ? Math.max(0, Math.floor((Date.parse(expiry) - Date.now()) / 1000))
      : 0;
  res.cookies.set(ACCESS_COOKIE, session?.accessToken ?? "", {
    ...policy,
    maxAge: lifetime(session?.accessTokenExpiresAt),
  });
  res.cookies.set(REFRESH_COOKIE, session?.refreshToken ?? "", {
    ...policy,
    maxAge: lifetime(session?.refreshTokenExpiresAt),
  });
  return res;
}

function forwardResponse(upstream: Response) {
  const headers = new Headers(noStore);
  const type = upstream.headers.get("content-type");
  if (type) headers.set("Content-Type", type);
  return new NextResponse(upstream.body, { status: upstream.status, headers });
}

async function route(req: NextRequest, { params }: Context) {
  const { segments } = await params;
  if (!segments.every((item) => /^[a-z0-9_-]+$/i.test(item)))
    return failure(404, "Route not found");
  const path = "/" + segments.join("/");
  const method = req.method;
  const issuing =
    method === "POST" &&
    ["/auth/login", "/auth/register", "/auth/refresh"].includes(path);
  const refreshing = method === "POST" && path === "/auth/refresh";
  const loggingOut = method === "POST" && path === "/auth/logout";
  // Public health check, used to wake a sleeping API before signing in.
  const health = method === "GET" && path === "/health";
  if (
    !modules.has(segments[0]) &&
    !issuing &&
    !loggingOut &&
    !health &&
    !(method === "GET" && path === "/auth/me")
  ) {
    return failure(404, "Route not found");
  }

  const host = req.headers.get("host");
  if (
    method !== "GET" &&
    (!host || req.headers.get("origin") !== protocol(req) + "://" + host)
  ) {
    return failure(403, "Request origin is not allowed");
  }

  const accessToken = req.cookies.get(ACCESS_COOKIE)?.value;
  const refreshToken = req.cookies.get(REFRESH_COOKIE)?.value;
  if (loggingOut && !refreshToken)
    return writeCookies(
      req,
      new NextResponse(null, { status: 204, headers: noStore }),
    );
  if (refreshing && !refreshToken) return failure(401, "Sign in to continue");
  if (!issuing && !loggingOut && !health && !accessToken)
    return failure(401, "Sign in to continue");

  const base = (
    process.env.INSPECTFLOW_API_URL ??
    process.env.NEXT_PUBLIC_API_URL ??
    "http://localhost:5001"
  ).replace(/\/+$/, "");
  try {
    const body =
      refreshing || loggingOut
        ? JSON.stringify({ refreshToken })
        : method === "GET"
          ? undefined
          : (await req.text()) || undefined;
    const upstream = await fetch(base + path + req.nextUrl.search, {
      method,
      body,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(20000),
      headers: {
        ...(body ? { "Content-Type": "application/json" } : {}),
        ...(!issuing && !loggingOut && !health && accessToken
          ? { Authorization: "Bearer " + accessToken }
          : {}),
      },
    });
    if (loggingOut && upstream.ok) {
      return writeCookies(
        req,
        new NextResponse(null, { status: 204, headers: noStore }),
      );
    }
    if (issuing && upstream.ok) {
      const validated = upstreamSession.safeParse(await upstream.json());
      if (!validated.success)
        return failure(502, "The API returned an invalid session");
      return writeCookies(
        req,
        NextResponse.json(
          { user: validated.data.user },
          { status: upstream.status, headers: noStore },
        ),
        validated.data,
      );
    }
    return forwardResponse(upstream);
  } catch {
    return failure(
      502,
      "Cannot reach the InspectFlow API. Retry in a few seconds.",
    );
  }
}

export { route as GET, route as POST, route as PATCH, route as DELETE };
