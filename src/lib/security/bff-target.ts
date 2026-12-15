/**
 * Resolves the upstream backend API URL from server environment and validates path segments
 * to prevent SSRF or path traversal.
 */
export function buildUpstreamUrl(
  pathSegments: string[],
  search: string = "",
  configuredBaseUrl?: string,
): URL {
  const rawBase = (
    configuredBaseUrl ??
    process.env.API_BASE_URL ??
    process.env.NEXT_PUBLIC_API_BASE_URL ??
    ""
  ).trim();

  if (!rawBase) {
    throw new Error("Backend API base URL is not configured");
  }

  const baseUrl = new URL(rawBase);
  const isLoopback = ["localhost", "127.0.0.1", "[::1]"].includes(
    baseUrl.hostname.toLowerCase(),
  );
  if (
    baseUrl.protocol !== "https:" &&
    !(baseUrl.protocol === "http:" && isLoopback)
  ) {
    throw new Error("Upstream API base URL must use HTTPS");
  }

  const sanitizedSegments: string[] = [];
  for (const segment of pathSegments) {
    if (!segment) continue;

    let decoded = segment;
    try {
      decoded = decodeURIComponent(segment);
    } catch {
      throw new Error("Malformed path segment");
    }

    if (
      segment === "." ||
      segment === ".." ||
      decoded === "." ||
      decoded === ".." ||
      decoded.includes("/") ||
      decoded.includes("\\") ||
      decoded.includes("\0") ||
      decoded.includes("..") ||
      /[\r\n]/.test(decoded)
    ) {
      throw new Error("Unsafe path segment");
    }

    sanitizedSegments.push(encodeURIComponent(decoded));
  }

  const basePath = baseUrl.pathname.replace(/\/+$/, "");
  const joinedPath = sanitizedSegments.length
    ? `${basePath}/${sanitizedSegments.join("/")}`
    : basePath || "/";

  const upstream = new URL(joinedPath, baseUrl.origin);
  if (upstream.origin !== baseUrl.origin) {
    throw new Error("Upstream origin mismatch");
  }

  if (search) {
    upstream.search = search.startsWith("?") ? search : `?${search}`;
  }

  return upstream;
}
