// Free hosting puts the API to sleep when nobody uses it, and waking can take
// more than a minute. Sign-in waits for the health check first, so credentials
// are sent once, to a server that can answer.

const HEALTH = "/api/inspectflow/health";

async function isAwake() {
  try {
    return (await fetch(HEALTH, { cache: "no-store" })).ok;
  } catch {
    return false;
  }
}

/** Starts waking the server early, for example when the sign-in page opens. */
export function prewarmApi() {
  void isAwake();
}

/**
 * Resolves true once the API answers, false if it never does.
 * `onSlow` runs if the wait is long enough to be worth explaining.
 */
export async function waitForApi(onSlow?: () => void, timeoutMs = 150_000) {
  const slow = onSlow ? setTimeout(onSlow, 2_500) : undefined;
  const deadline = Date.now() + timeoutMs;
  try {
    while (!(await isAwake())) {
      if (Date.now() >= deadline) return false;
      await new Promise((resolve) => setTimeout(resolve, 5_000));
    }
    return true;
  } finally {
    clearTimeout(slow);
  }
}
