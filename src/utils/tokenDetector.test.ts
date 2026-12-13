import { describe, expect, it } from "vitest";
import { decodeJwtValue, detectTokens } from "./tokenDetector";
import type { ApiRequest } from "../types/api";

describe("token detection", () => {
  it("decodes a JWT payload", () => {
    const encode = (value: object) =>
      btoa(JSON.stringify(value)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    const token = `${encode({ alg: "HS256", typ: "JWT" })}.${encode({
      sub: "user-1",
      iss: "devtrace",
      exp: 4102444800,
    })}.signature`;

    expect(decodeJwtValue(`Bearer ${token}`)?.subject).toBe("user-1");
  });

  it("detects bearer authorization headers", () => {
    const request: ApiRequest = {
      id: "1",
      url: "https://api.example.com",
      method: "GET",
      requestHeaders: { Authorization: "Bearer abc.def.ghi" },
      responseHeaders: {},
      startTime: 1,
    };

    expect(detectTokens(request)[0].kind).toBe("bearer");
  });
});
