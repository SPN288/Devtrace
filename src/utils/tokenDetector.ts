import type { ApiRequest } from "../types/api";

export interface JwtTokenInfo {
  header: Record<string, unknown>;
  payload: Record<string, unknown>;
  raw: string;
  algorithm?: string;
  tokenType?: string;
  subject?: string;
  issuer?: string;
  issuedAt?: number;
  expiration?: number;
  role?: string;
}

export interface TokenMatch {
  name: string;
  value: string;
  source: "requestHeader" | "responseHeader" | "requestBody" | "responseBody";
  kind: "bearer" | "apiKey" | "token";
  jwt?: JwtTokenInfo;
}

const TOKEN_KEY_PATTERNS = [
  "authorization",
  "x-api-key",
  "x-auth-token",
  "x-access-token",
  "proxy-authorization",
  "token",
  "accessToken",
  "access_token",
  "idToken",
  "id_token",
  "refreshToken",
  "refresh_token",
  "jwt",
];

export function detectTokens(request: ApiRequest): TokenMatch[] {
  const matches: TokenMatch[] = [];

  const addHeaderMatch = (name: string, value: string, source: TokenMatch["source"]): void => {
    if (!value) {
      return;
    }

    const normalized = name.toLowerCase();
    const kind = normalized.includes("authorization") || value.toLowerCase().startsWith("bearer ") ? "bearer" : normalized.includes("key") || normalized.includes("token") ? "apiKey" : "token";

    matches.push({
      name,
      value,
      source,
      kind,
      jwt: decodeJwtValue(value),
    });
  };

  Object.entries(request.requestHeaders ?? {}).forEach(([name, value]) => {
    if (TOKEN_KEY_PATTERNS.some((pattern) => name.toLowerCase().includes(pattern))) {
      addHeaderMatch(name, value, "requestHeader");
    }
  });

  Object.entries(request.responseHeaders ?? {}).forEach(([name, value]) => {
    if (TOKEN_KEY_PATTERNS.some((pattern) => name.toLowerCase().includes(pattern))) {
      addHeaderMatch(name, value, "responseHeader");
    }
  });

  const bodyMatches = collectTokenMatchesFromBody(request.requestBody ?? "", "requestBody");
  const responseBodyMatches = collectTokenMatchesFromBody(request.responseBody ?? "", "responseBody");

  matches.push(...bodyMatches, ...responseBodyMatches);

  return matches;
}

function collectTokenMatchesFromBody(rawBody: string, source: TokenMatch["source"]): TokenMatch[] {
  if (!rawBody) {
    return [];
  }

  const directMatches: TokenMatch[] = [];

  try {
    const parsed = JSON.parse(rawBody);
    const relations = collectTokenFields(parsed, "");

    relations.forEach(([key, value]) => {
      if (!value || !TOKEN_KEY_PATTERNS.some((pattern) => key.toLowerCase().includes(pattern))) {
        return;
      }

      directMatches.push({
        name: key,
        value,
        source,
        kind: key.toLowerCase().includes("authorization") || value.toLowerCase().startsWith("bearer ") ? "bearer" : key.toLowerCase().includes("key") ? "apiKey" : "token",
        jwt: decodeJwtValue(value),
      });
    });
  } catch {
    const tokenRegex = /(Bearer\s+[A-Za-z0-9._-]+|(?:accessToken|access_token|idToken|id_token|refreshToken|refresh_token|token|jwt|apiKey|Authorization)\s*[:=]\s*[\w.-]+)/gi;
    const matched = rawBody.match(tokenRegex);

    matched?.forEach((entry) => {
      const normalized = entry.trim();
      const separatorIndex = normalized.indexOf(":");
      const equalsIndex = normalized.indexOf("=");
      const splitIndex = Math.max(separatorIndex, equalsIndex);

      if (splitIndex > 0) {
        const key = normalized.slice(0, splitIndex).trim();
        const value = normalized.slice(splitIndex + 1).trim();

        if (value) {
          directMatches.push({
            name: key,
            value: value.replace(/^Bearer\s+/i, ""),
            source,
            kind: value.toLowerCase().startsWith("bearer ") || key.toLowerCase().includes("authorization") ? "bearer" : "token",
            jwt: decodeJwtValue(value),
          });
        }
      }
    });
  }

  return directMatches;
}

function collectTokenFields(value: unknown, prefix: string): Array<[string, string]> {
  const matches: Array<[string, string]> = [];

  if (Array.isArray(value)) {
    value.forEach((item, index) => {
      matches.push(...collectTokenFields(item, `${prefix}[${index}]`));
    });

    return matches;
  }

  if (value && typeof value === "object") {
    Object.entries(value as Record<string, unknown>).forEach(([key, nestedValue]) => {
      const nextKey = prefix ? `${prefix}.${key}` : key;

      if (typeof nestedValue === "string") {
        if (TOKEN_KEY_PATTERNS.some((pattern) => nextKey.toLowerCase().includes(pattern))) {
          matches.push([nextKey, nestedValue]);
        }
      } else {
        matches.push(...collectTokenFields(nestedValue, nextKey));
      }
    });

    return matches;
  }

  if (typeof value === "string" && prefix && TOKEN_KEY_PATTERNS.some((pattern) => prefix.toLowerCase().includes(pattern))) {
    matches.push([prefix, value]);
  }

  return matches;
}

export function decodeJwtValue(value: string): JwtTokenInfo | undefined {
  if (!value) {
    return undefined;
  }

  const normalized = value.trim();
  const token = normalized.replace(/^Bearer\s+/i, "").trim();

  if (!token || token.split(".").length !== 3) {
    return undefined;
  }

  try {
    const [headerSegment, payloadSegment] = token.split(".");
    const convert = (segment: string) => {
      const sanitized = segment.replace(/-/g, "+").replace(/_/g, "/");
      const pad = sanitized.length % 4;
      const adjusted = pad === 0 ? sanitized : sanitized + "=".repeat(4 - pad);
      return JSON.parse(atob(adjusted));
    };

    const header = convert(headerSegment);
    const payload = convert(payloadSegment);

    return {
      header,
      payload,
      raw: token,
      algorithm: typeof header.alg === "string" ? header.alg : undefined,
      tokenType: typeof header.typ === "string" ? header.typ : undefined,
      subject: typeof payload.sub === "string" ? payload.sub : undefined,
      issuer: typeof payload.iss === "string" ? payload.iss : undefined,
      issuedAt: typeof payload.iat === "number" ? payload.iat : undefined,
      expiration: typeof payload.exp === "number" ? payload.exp : undefined,
      role: typeof payload.role === "string" ? payload.role : typeof payload.roles === "string" ? payload.roles : undefined,
    };
  } catch {
    return undefined;
  }
}

export function formatJwtExpiration(expiration?: number): string {
  if (expiration === undefined || expiration === null) {
    return "Expiration: Not provided";
  }

  const date = new Date(expiration * 1000);
  const now = Date.now();

  if (date.getTime() <= now) {
    return "Expired";
  }

  const diffMs = date.getTime() - now;
  const hours = Math.max(0, Math.floor(diffMs / 3600000));

  if (hours > 0) {
    return `Expires in ${hours} hour${hours === 1 ? "" : "s"}`;
  }

  const minutes = Math.max(0, Math.floor(diffMs / 60000));
  return minutes > 0 ? `Expires in ${minutes} minute${minutes === 1 ? "" : "s"}` : `Expires soon`;
}
