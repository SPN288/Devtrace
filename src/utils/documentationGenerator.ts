import type { ApiRequest } from "../types/api";

export function generateApiDocumentation(requests: ApiRequest[]): string {
  const uniquePaths = new Map<string, ApiRequest[]>();

  requests.forEach((request) => {
    const path = `${request.method} ${new URL(request.url).pathname}`;
    const list = uniquePaths.get(path) ?? [];
    list.push(request);
    uniquePaths.set(path, list);
  });

  const sections = Array.from(uniquePaths.entries()).map(([key, items]) => {
    const [method, pathname] = key.split(" ");
    const selected = items[0];
    const responseBody = selected.responseBody ?? "{}";

    return `## ${method} ${pathname}\n\n### Request\n\nMethod: ${method}\n\nURL:\n${selected.url}\n\n### Response\n\nStatus: ${selected.status ?? "Unknown"}\n\n\`\`\`json\n${formatJson(responseBody)}\n\`\`\``;
  });

  return `# DevTrace API Documentation\n\n${sections.join("\n\n")}`;
}

function formatJson(value: string): string {
  try {
    return JSON.stringify(JSON.parse(value), null, 2);
  } catch {
    return value;
  }
}
