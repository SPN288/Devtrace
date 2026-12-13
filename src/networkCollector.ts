import type { ApiRequest } from "./types/api";

type DevToolsRequest =
  chrome.devtools.network.Request & {
    _resourceType?: string;
  };

export function startNetworkCapture(
  onRequest: (request: ApiRequest) => void
) {
  console.log("DevTrace: Starting network capture");

  chrome.devtools.network.onRequestFinished.addListener(
    (entry) => {
      const request = entry.request;
      const response = entry.response;

      const resourceType = (
        entry as DevToolsRequest
      )._resourceType;

      console.log(
        "DevTrace network request:",
        request.method,
        request.url,
        resourceType
      );

      if (
        resourceType !== "xhr" &&
        resourceType !== "fetch"
      ) {
        return;
      }

      const apiRequest: ApiRequest = {
        id: crypto.randomUUID(),

        url: request.url,
        method: request.method,

        status: response.status,
        statusText: response.statusText,

        requestHeaders: headersToObject(
          request.headers
        ),

        responseHeaders: headersToObject(
          response.headers
        ),

        requestBody: request.postData?.text,

        startTime: Date.now(),

        duration: entry.time,

        resourceType
      };

      entry.getContent((content) => {
        if (content) {
          apiRequest.responseBody = content;
        }

        onRequest(apiRequest);
      });
    }
  );
}

function headersToObject(
  headers: Array<{
    name: string;
    value: string;
  }>
): Record<string, string> {
  return headers.reduce<Record<string, string>>(
    (result, header) => {
      result[header.name] = header.value;

      return result;
    },
    {}
  );
}