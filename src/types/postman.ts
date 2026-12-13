export interface PostmanHeader {
  key: string;
  value: string;
  type?: string;
}

export interface PostmanRequest {
  method: string;

  header?: PostmanHeader[];

  body?: {
    mode: "raw";
    raw: string;
    options?: {
      raw: {
        language: string;
      };
    };
  };

  url: {
    raw: string;
    protocol?: string;
    host?: string[];
    path?: string[];
  };
}

export interface PostmanItem {
  name: string;

  request: PostmanRequest;
}

export interface PostmanCollection {
  info: {
    name: string;

    schema:
      "https://schema.getpostman.com/json/collection/v2.1.0/collection.json";
  };

  item: PostmanItem[];
}