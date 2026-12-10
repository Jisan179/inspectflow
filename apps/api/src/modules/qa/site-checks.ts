import { BadRequestException, ServiceUnavailableException } from "@nestjs/common";
import { parse, type DefaultTreeAdapterMap } from "parse5";

type Node = DefaultTreeAdapterMap["node"];
type Element = DefaultTreeAdapterMap["element"];
type Finding = { code: string; path: string; detail: string };

function normalizePath(root: URL, path: string) {
  let target: URL;
  try {
    if (!path.startsWith("/") || path.startsWith("//") || path.includes("\\")) throw new Error();
    target = new URL(path, root);
  } catch {
    throw new BadRequestException("Enter relative paths such as /checkout");
  }
  if (target.origin !== root.origin || target.search || target.hash) {
    throw new BadRequestException("Use paths on the configured staging site without query strings");
  }
  return target.pathname;
}

async function request(root: URL, path: string, method = "GET") {
  return fetch(new URL(path, root), {
    method,
    redirect: "manual",
    signal: AbortSignal.timeout(3500),
  });
}

async function readHtml(response: Response) {
  const reader = response.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > 512_000) throw new Error("Page is too large to check");
      chunks.push(chunk.value);
    }
  } finally {
    await reader.cancel();
  }
  return Buffer.concat(chunks).toString("utf8");
}

function elements(node: Node, found: Element[] = []) {
  if ("tagName" in node) found.push(node);
  if ("childNodes" in node) for (const child of node.childNodes) elements(child, found);
  return found;
}

function attribute(element: Element, key: string) {
  return element.attrs.find((entry) => entry.name === key)?.value;
}

/** Request only the operator-configured staging origin, with no redirects or credentials. */
export async function inspectSite(configured: string | undefined, staging: string | null, paths: string[]) {
  if (!configured || !staging) throw new ServiceUnavailableException("Configure a staging URL and QA_SCAN_ORIGIN to run site checks");
  let origin: URL;
  try {
    origin = new URL(configured);
    if (!["http:", "https:"].includes(origin.protocol) || origin.origin !== new URL(staging).origin || origin.username || origin.password) throw new Error();
  } catch {
    throw new BadRequestException("The project staging site must match the configured scan origin");
  }

  const pages = Array.from(new Set(paths.map((p) => normalizePath(origin, p))));
  const linkPages = new Map<string, string>();
  const findings: Finding[] = [];
  await Promise.all(pages.map(async (page) => {
    let html: string;
    try {
      const response = await request(origin, page);
      if (!response.ok || !response.headers.get("content-type")?.includes("text/html")) {
        await response.body?.cancel();
        findings.push({ code: "PAGE_UNAVAILABLE", path: page, detail: "HTML page unavailable (HTTP " + response.status + ")" });
        return;
      }
      html = await readHtml(response);
    } catch {
      findings.push({ code: "PAGE_UNAVAILABLE", path: page, detail: "Could not read this staging page" });
      return;
    }
    const nodes = elements(parse(html));
    const title = nodes.find((node) => node.tagName === "title");
    if (!title?.childNodes.some((n) => "value" in n && n.value.trim())) {
      findings.push({ code: "MISSING_TITLE", path: page, detail: "The document title is empty" });
    }
    const missing = nodes.filter((node) => node.tagName === "img" && attribute(node, "alt") === undefined);
    if (missing.length) {
      findings.push({ code: "MISSING_ALT", path: page, detail: missing.length + " image(s) without an alt attribute" });
    }
    for (const node of nodes.filter((n) => n.tagName === "a")) {
      const href = attribute(node, "href");
      if (!href || href.startsWith("#") || href.length > 500) continue;
      try {
        const target = new URL(href, new URL(page, origin));
        if (target.origin === origin.origin && !target.username && !target.password && target.pathname !== page && !linkPages.has(target.pathname) && linkPages.size < 20) {
          linkPages.set(target.pathname, page);
        }
      } catch {
        // Ignore invalid or non-web links.
      }
    }
  }));

  await Promise.all(Array.from(linkPages, async ([link, page]) => {
    let status: number;
    try {
      status = (await request(origin, link, "HEAD")).status;
    } catch {
      return;
    }
    if (status === 404 || status === 410) findings.push({ code: "BROKEN_LINK", path: page, detail: link + " returned HTTP " + status });
  }));
  findings.sort((a, b) => a.path.localeCompare(b.path) || a.code.localeCompare(b.code) || a.detail.localeCompare(b.detail));
  return { pages: pages.length, findings };
}
