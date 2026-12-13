import { describe, expect, it } from "vitest";
import { isSensitiveHeader, maskSensitiveValue } from "./security";

describe("security helpers", () => {
  it("recognizes sensitive headers", () => {
    expect(isSensitiveHeader("Authorization")).toBe(true);
    expect(isSensitiveHeader("X-API-KEY")).toBe(true);
    expect(isSensitiveHeader("Accept")).toBe(false);
  });

  it("does not reveal long sensitive values", () => {
    expect(maskSensitiveValue("abcdefghijklm")).not.toContain("abcdefghijklm");
  });
});
