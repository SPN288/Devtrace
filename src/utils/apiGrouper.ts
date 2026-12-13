import type { ApiRequest } from "../types/api";

export interface GroupedRequests {
  name: string;
  requests: ApiRequest[];
}

export function getGroupNameFromUrl(url: string): string {
  try {
    const pathname = new URL(url).pathname;
    const segments = pathname.split("/").filter(Boolean);

    const apiIndex = segments.findIndex((segment) => segment.toLowerCase() === "api");
    const targetSegments = apiIndex >= 0 ? segments.slice(apiIndex + 1) : segments;

    const nextMeaningful = targetSegments.find((segment) =>
      !["v1", "v2", "v3", "graphql", "oauth", "auth", "login", "logout", "refresh"].includes(segment.toLowerCase()),
    );

    if (nextMeaningful) {
      return toLabel(nextMeaningful);
    }

    if (targetSegments.length > 0) {
      return toLabel(targetSegments[0]);
    }

    if (segments.length > 0) {
      return toLabel(segments[0]);
    }

    return "Other";
  } catch {
    return "Other";
  }
}

export function groupRequestsByApi(requests: ApiRequest[]): Record<string, ApiRequest[]> {
  return requests.reduce<Record<string, ApiRequest[]>>((groups, request) => {
    const groupName = getGroupNameFromUrl(request.url);
    groups[groupName] ??= [];
    groups[groupName].push(request);
    return groups;
  }, {});
}

export function getGroupedRequests(requests: ApiRequest[]): GroupedRequests[] {
  const grouped = groupRequestsByApi(requests);

  return Object.entries(grouped)
    .map(([name, items]) => ({
      name,
      requests: items,
    }))
    .sort((left, right) => left.name.localeCompare(right.name));
}

function toLabel(segment: string): string {
  const cleaned = segment.replace(/[^a-zA-Z0-9]/g, " ").trim();

  if (!cleaned) {
    return "Other";
  }

  return cleaned
    .split(/\s+/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}
