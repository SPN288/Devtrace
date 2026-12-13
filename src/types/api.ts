export interface ApiRequest {
  id: string;

  url: string;
  method: string;

  status?: number;
  statusText?: string;

  requestHeaders: Record<string, string>;
  responseHeaders: Record<string, string>;

  requestBody?: string;
  responseBody?: string;

  startTime: number;
  duration?: number;

  resourceType?: string;

  timings?: {
    blocked?: number;
    dns?: number;
    connect?: number;
    ssl?: number;
    send?: number;
    wait?: number;
    receive?: number;
  };
}