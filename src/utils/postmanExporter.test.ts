import { describe, expect, it } from "vitest";
import { createPostmanCollection } from "./postmanExporter";
import type { ApiRequest } from "../types/api";

const request: ApiRequest = {
  id: "1",
  url: "https://api.example.com/v1/users",
  method: "POST",
  status: 200,
  requestHeaders: {
    "Content-Type": "application/json",
    Authorization: "Bearer secret-token",
    Cookie: "session=secret",
    "X-Api-Key": "api-secret",
  },
  responseHeaders: {},
  requestBody: '{"name":"Ada"}',
  startTime: 1,
};

describe("createPostmanCollection", () => {
  it("uses baseUrl variables and bearer token variables", () => {
    const collection = createPostmanCollection([request], {
      replaceHostWithBaseUrl: true,
      useTokenVariable: true,
      includeAuthorization: true,
      includeSensitiveValues: true,
    });

    const postmanRequest = collection.item[0].request;
    expect(postmanRequest.url.raw).toBe("{{baseUrl}}/v1/users");
    expect(postmanRequest.header).toContainEqual({
      key: "Authorization",
      value: "Bearer {{token}}",
    });
  });

  it("excludes sensitive headers when explicitly disabled", () => {
    const collection = createPostmanCollection([request], {});
    const headers = collection.item[0].request.header ?? [];

    expect(headers.map((header) => header.key)).toEqual(["Content-Type"]);
  });
});
