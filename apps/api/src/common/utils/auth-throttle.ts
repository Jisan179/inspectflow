import { ExecutionContext } from "@nestjs/common";

// The dashboard calls the API from its own server, so many people arrive from
// the same IP address. Sign-in attempts are therefore counted per IP *and*
// account, with a higher ceiling per IP so that trying many accounts from one
// address is still limited.

/** Attempts per IP, across all accounts, as a multiple of the per-account limit. */
export const AUTH_IP_CEILING_FACTOR = 10;

export function accountTracker(req: Record<string, any>): string {
  const email: unknown = req.body?.email;
  const account =
    typeof email === "string" ? email.trim().toLowerCase().slice(0, 254) : "";
  return `${req.ip}:${account}`;
}

/** The per-IP ceiling applies to sign-in and registration only. */
export function isNotSignIn(context: ExecutionContext): boolean {
  return !(
    context.getClass().name === "AuthController" &&
    ["login", "register"].includes(context.getHandler().name)
  );
}
