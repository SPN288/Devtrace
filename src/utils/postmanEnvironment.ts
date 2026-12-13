export interface PostmanEnvironmentValue {
  key: string;
  value: string;
  enabled: boolean;
  type?: "default" | "secret";
}

export interface PostmanEnvironment {
  name: string;
  values: PostmanEnvironmentValue[];
  _postman_variable_scope: "environment";
  _postman_exported_using: string;
  _postman_exported_at: string;
}

export function createPostmanEnvironment({
  baseUrl,
  token,
  includeSensitiveValues = false,
}: {
  baseUrl?: string;
  token?: string;
  includeSensitiveValues?: boolean;
} = {}): PostmanEnvironment {
  const values: PostmanEnvironmentValue[] = [
    {
      key: "baseUrl",
      value: baseUrl ?? "https://api.example.com",
      enabled: true,
      type: "default",
    },
  ];

  if (token) {
    values.push({
      key: "token",
      value: includeSensitiveValues ? token : "",
      enabled: true,
      type: includeSensitiveValues ? "secret" : "default",
    });
  }

  return {
    name: "DevTrace Environment",
    values,
    _postman_variable_scope: "environment",
    _postman_exported_using: "DevTrace",
    _postman_exported_at: new Date().toISOString(),
  };
}
