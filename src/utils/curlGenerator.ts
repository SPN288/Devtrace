import type { ApiRequest } from "../types/api";
import { isSensitiveHeader } from "./security";

export function generateCurlCommand(
  request: ApiRequest,
  options: {
    includeSensitiveData?: boolean;
  } = {},
): string {
  const { includeSensitiveData = false } = options;
  const headers = Object.entries(request.requestHeaders ?? {});
  const curlParts = [
    "curl",
    `'${escapeShellArg(request.url)}'`,
    "-X",
    request.method,
  ];

  headers.forEach(([key, value]) => {
    const isSensitive = isSensitiveHeader(key);
    const headerValue = includeSensitiveData || !isSensitive ? value : "[REDACTED]";

    curlParts.push("-H", `'${escapeShellArg(`${key}: ${headerValue}`)}'`);
  });

  if (request.requestBody) {
    const body = includeSensitiveData ? request.requestBody : redactBodyValue(request.requestBody);
    curlParts.push("--data-raw", `'${escapeShellArg(body)}'`);
  }

  return curlParts.join(" ").replace(/'/g, "'\\''");
}

function escapeShellArg(value: string): string {
  return value
    .replace(/'/g, "'\\''")
    .replace(/\\/g, "\\\\");
}

function redactBodyValue(value: string): string {
  try {
    const parsed = JSON.parse(value);
    return JSON.stringify(redactJsonObject(parsed), null, 2);
  } catch {
    return value;
  }
}

function redactJsonObject(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(redactJsonObject);
  }

  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, nestedValue]) => [
        key,
        /password|passwd|secret|client_secret|access_token|refresh_token|id_token|api_key|apiKey|authorization|cookie/i.test(key) ? "[REDACTED]" : redactJsonObject(nestedValue),
      ]),
    );
  }

  return value;
}

export function buildRequestCopyText(request: ApiRequest, includeSensitiveData = false): string {
  const headers = Object.entries(request.requestHeaders ?? {});
  const bodyText = request.requestBody ?? "";
  const lines = [
    `${request.method} ${request.url}`,
    "",
    "Headers:",
    ...headers.map(([key, value]) => {
      const shouldHide = isSensitiveHeader(key) && !includeSensitiveData;
      return `${key}: ${shouldHide ? "[REDACTED]" : value}`;
    }),
  ];

  if (bodyText) {
    lines.push("", "Body:", includeSensitiveData ? bodyText : redactBodyValue(bodyText));
  }

  return lines.join("\n");
}
