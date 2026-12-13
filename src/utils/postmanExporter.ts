import type { ApiRequest } from "../types/api";

import type {
  PostmanCollection,
  PostmanItem,
  PostmanHeader,
} from "../types/postman";

export interface PostmanExportOptions {
  groupByApi?: boolean;
  replaceHostWithBaseUrl?: boolean;
  useTokenVariable?: boolean;
  includeSensitiveValues?: boolean;
  groupNameResolver?: (request: ApiRequest) => string;
}

export function createPostmanCollection(
  requests: ApiRequest[],
  collectionNameOrOptions: string | PostmanExportOptions = "DevTrace API Collection",
): PostmanCollection {
  const options: PostmanExportOptions =
    typeof collectionNameOrOptions === "string"
      ? {}
      : collectionNameOrOptions;

  const collectionName =
    typeof collectionNameOrOptions === "string"
      ? collectionNameOrOptions
      : "DevTrace API Collection";

  const groupedRequests = options.groupByApi
    ? requests.reduce<Record<string, ApiRequest[]>>((groups, request) => {
        const groupName = options.groupNameResolver?.(request) ?? getGroupName(request.url);
        groups[groupName] ??= [];
        groups[groupName].push(request);
        return groups;
      }, {})
    : { default: requests };

  const items: PostmanItem[] = Object.values(groupedRequests).flatMap((group) =>
    group.map((api) => {
      const headers: PostmanHeader[] = Object.entries(api.requestHeaders ?? {}).map(([key, value]) => ({
        key,
        value,
      }));

      const url = options.replaceHostWithBaseUrl ? replaceHostWithBaseUrl(api.url) : api.url;

      const item: PostmanItem = {
        name: `${api.method} ${getPath(url)}`,
        request: {
          method: api.method,
          header: headers,
          url: {
            raw: url,
          },
        },
      };

      if (api.requestBody) {
        item.request.body = {
          mode: "raw",
          raw: api.requestBody,
          options: {
            raw: {
              language: "json",
            },
          },
        };
      }

      return item;
    }),
  );

  return {
    info: {
      name: collectionName,
      schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
    },
    item: items,
  };
}

function getPath(url: string): string {
  try {
    return new URL(url).pathname;
  } catch {
    return url;
  }
}

function getGroupName(url: string): string {
  try {
    const pathname = new URL(url).pathname;
    const segments = pathname.split("/").filter(Boolean);
    return segments[0] ? segments[0].replace(/[^a-z0-9]/gi, "") || "Other" : "Other";
  } catch {
    return "Other";
  }
}

function replaceHostWithBaseUrl(url: string): string {
  try {
    const parsed = new URL(url);
    return `{{baseUrl}}${parsed.pathname}${parsed.search}`;
  } catch {
    return url;
  }
}

export function downloadPostmanCollection(collection: PostmanCollection) {
  downloadJsonFile(collection, "devtrace-postman-collection.json");
}

export function downloadJsonFile(payload: object, filename: string) {
  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");

  anchor.href = url;
  anchor.download = filename;
  anchor.click();

  URL.revokeObjectURL(url);
}