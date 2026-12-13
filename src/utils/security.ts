export const SENSITIVE_HEADER_NAMES = new Set([
  "authorization",
  "cookie",
  "set-cookie",
  "x-api-key",
  "x-auth-token",
  "x-access-token",
  "proxy-authorization",
]);

export const SENSITIVE_FIELD_KEYS = new Set([
  "password",
  "passwd",
  "secret",
  "client_secret",
  "access_token",
  "refresh_token",
  "id_token",
  "api_key",
  "apiKey",
  "authorization",
  "cookie",
]);

export function isSensitiveHeader(name: string): boolean {
  return SENSITIVE_HEADER_NAMES.has(name.trim().toLowerCase());
}

export function isLikelySensitiveKey(key: string): boolean {
  const normalized = key.trim().toLowerCase();

  return SENSITIVE_FIELD_KEYS.has(normalized) || normalized.includes("secret") || normalized.includes("token");
}

export function maskSensitiveValue(value: string): string {
  const trimmed = (value ?? "").trim();

  if (!trimmed) {
    return "";
  }

  if (trimmed.length <= 8) {
    return `${trimmed.slice(0, 2)}••••${trimmed.slice(-2)}`;
  }

  return `${trimmed.slice(0, 6)}••••••••••${trimmed.slice(-4)}`;
}

export function getHeaderDisplayValue(
  name: string,
  value: string,
  showSensitive = false,
): string {
  if (!value) {
    return "";
  }

  return showSensitive || !isSensitiveHeader(name)
    ? value
    : maskSensitiveValue(value);
}

export function formatJsonValue(value: string): string {
  if (!value) {
    return "";
  }

  try {
    return JSON.stringify(JSON.parse(value), null, 2);
  } catch {
    return value;
  }
}

export function redactSensitiveText(value: string): string {
  if (!value) {
    return "";
  }

  return value
    .replace(/("(?:password|passwd|secret|client_secret|access_token|refresh_token|id_token|api_key|apiKey|authorization|cookie)"\s*:\s*")([^"]*)(")/gi, '$1' + maskSensitiveValue('$2') + '$3')
    .replace(/(Authorization:\s*Bearer\s+)([^\s]+)/gi, '$1' + maskSensitiveValue('$2'))
    .replace(/(Bearer\s+)([A-Za-z0-9._-]{20,})/gi, '$1' + maskSensitiveValue('$2'));
}
