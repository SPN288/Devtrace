import { useEffect, useMemo, useRef, useState } from "react";
import "./styles.css";

import type { ApiRequest } from "./types/api";
import { startNetworkCapture } from "./networkCollector";
import { getGroupedRequests } from "./utils/apiGrouper";
import { buildRequestCopyText, generateCurlCommand } from "./utils/curlGenerator";
import { generateApiDocumentation } from "./utils/documentationGenerator";
import { createPostmanCollection, downloadJsonFile, downloadTextFile } from "./utils/postmanExporter";
import { createPostmanEnvironment } from "./utils/postmanEnvironment";
import {
  formatJsonValue,
  getHeaderDisplayValue,
  isSensitiveHeader,
  maskSensitiveValue,
} from "./utils/security";
import { detectTokens, formatJwtExpiration } from "./utils/tokenDetector";

const METHOD_OPTIONS = ["ALL", "GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "HEAD"];
const DETAIL_TABS = ["Overview", "Headers", "Request", "Response", "Auth"] as const;
type DetailTab = (typeof DETAIL_TABS)[number];
type ViewMode = "list" | "group";

function removeSensitiveHeaders(headers: Record<string, string>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(headers).filter(([name]) => !isSensitiveHeader(name)),
  );
}

function App() {
  const [requests, setRequests] = useState<ApiRequest[]>([]);
  const [selectedRequest, setSelectedRequest] = useState<ApiRequest | null>(null);
  const [selectedRequests, setSelectedRequests] = useState<Set<string>>(new Set());
  const [methodFilter, setMethodFilter] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [viewMode, setViewMode] = useState<ViewMode>("list");
  const [activeTab, setActiveTab] = useState<DetailTab>("Overview");
  const [showSensitiveValues, setShowSensitiveValues] = useState(false);
  const [isCapturing, setIsCapturing] = useState(true);
  const [captureLimit, setCaptureLimit] = useState(500);
  const [replayStatus, setReplayStatus] = useState("");
  const isCapturingRef = useRef(true);
  const captureLimitRef = useRef(500);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportSettings, setExportSettings] = useState({
    groupByApi: true,
    replaceHostWithBaseUrl: true,
    useTokenVariable: true,
    includeAuthorization: false,
    includeCookies: false,
    includeApiKeys: false,
    format: "collection" as "collection" | "collection+environment",
  });

  useEffect(() => {
    startNetworkCapture((request) => {
      if (!isCapturingRef.current) {
        return;
      }
      setRequests((previous) => {
        const next = [...previous, request];
        return next.length > captureLimitRef.current
          ? next.slice(next.length - captureLimitRef.current)
          : next;
      });
    });
  }, []);

  useEffect(() => {
    isCapturingRef.current = isCapturing;
  }, [isCapturing]);

  useEffect(() => {
    captureLimitRef.current = captureLimit;
  }, [captureLimit]);

  useEffect(() => {
    chrome.storage.local.get(["devtrace.requests"], (stored) => {
      const restored = stored["devtrace.requests"];
      if (Array.isArray(restored)) {
        setRequests(restored as ApiRequest[]);
      }
    });
  }, []);

  useEffect(() => {
    chrome.storage.local.set({ "devtrace.requests": requests });
  }, [requests]);

  const filteredRequests = useMemo(() => {
    const trimmedQuery = searchQuery.trim().toLowerCase();

    return requests.filter((request) => {
      const matchesMethod = methodFilter === "ALL" || request.method.toUpperCase() === methodFilter;

      if (!matchesMethod) {
        return false;
      }

      if (!trimmedQuery) {
        return true;
      }

      const tokenNames = detectTokens(request).map((token) => token.name).join(" ");
      const searchableText = [
        request.method,
        request.url,
        JSON.stringify(request.requestHeaders ?? {}),
        request.requestBody ?? "",
        JSON.stringify(request.responseHeaders ?? {}),
        request.responseBody ?? "",
        tokenNames,
      ]
        .join(" ")
        .toLowerCase();

      return searchableText.includes(trimmedQuery);
    });
  }, [methodFilter, requests, searchQuery]);

  const groupedRequests = useMemo(() => getGroupedRequests(filteredRequests), [filteredRequests]);
  const selectedRequestTokens = useMemo(
    () => (selectedRequest ? detectTokens(selectedRequest) : []),
    [selectedRequest],
  );

  function toggleRequest(id: string) {
    setSelectedRequests((previous) => {
      const next = new Set(previous);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  function selectAllFiltered() {
    const filteredIds = filteredRequests.map((request) => request.id);
    const allSelected = filteredIds.every((id) => selectedRequests.has(id));

    setSelectedRequests((previous) => {
      const next = new Set(previous);
      if (allSelected) {
        filteredIds.forEach((id) => next.delete(id));
      } else {
        filteredIds.forEach((id) => next.add(id));
      }
      return next;
    });
  }

  function clearAll() {
    setRequests([]);
    setSelectedRequest(null);
    setSelectedRequests(new Set());
  }

  function getStatusTone(status?: number) {
    if (!status) {
      return "neutral";
    }
    if (status >= 200 && status < 300) {
      return "success";
    }
    if (status >= 300 && status < 400) {
      return "warning";
    }
    if (status >= 400 && status < 500) {
      return "danger";
    }
    if (status >= 500) {
      return "critical";
    }
    return "neutral";
  }

  function getBaseUrl(requestsToUse: ApiRequest[]) {
    const uniqueHosts = new Set<string>();
    for (const request of requestsToUse) {
      try {
        uniqueHosts.add(new URL(request.url).origin);
      } catch {
        // Ignore invalid URLs.
      }
    }

    if (uniqueHosts.size === 1) {
      return [...uniqueHosts][0];
    }

    return [...uniqueHosts][0] ?? "https://api.example.com";
  }

  function getSelectedRequests() {
    return requests.filter((request) => selectedRequests.has(request.id));
  }

  async function copyText(value: string) {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      // Browser clipboard may be unavailable; the value will still be usable in the UI fallback.
    }
  }

  async function replayRequest(request: ApiRequest) {
    setReplayStatus("Sending request...");

    try {
      const response = await fetch(request.url, {
        method: request.method,
        headers: showSensitiveValues ? request.requestHeaders : removeSensitiveHeaders(request.requestHeaders),
        body: ["GET", "HEAD"].includes(request.method.toUpperCase())
          ? undefined
          : request.requestBody,
        credentials: "include",
      });
      const body = await response.text();
      setReplayStatus(`${response.status} ${response.statusText}${body ? ` - ${body.length} bytes` : ""}`);
    } catch (error) {
      setReplayStatus(error instanceof Error ? error.message : "Replay failed");
    }
  }

  function handleDownloadCollection() {
    const selected = getSelectedRequests();
    if (selected.length === 0) {
      alert("Select at least one API request.");
      return;
    }

    const collection = createPostmanCollection(selected, {
      groupByApi: exportSettings.groupByApi,
      replaceHostWithBaseUrl: exportSettings.replaceHostWithBaseUrl,
      useTokenVariable: exportSettings.useTokenVariable,
      includeSensitiveValues: exportSettings.includeAuthorization || exportSettings.includeCookies || exportSettings.includeApiKeys,
      includeAuthorization: exportSettings.includeAuthorization,
      includeCookies: exportSettings.includeCookies,
      includeApiKeys: exportSettings.includeApiKeys,
      groupNameResolver: (request) => request.method + " " + request.url,
    });

    downloadJsonFile(collection, "devtrace-postman-collection.json");

    if (exportSettings.format === "collection+environment") {
      const environment = createPostmanEnvironment({
        baseUrl: getBaseUrl(selected),
        token: selected.find((request) => request.requestHeaders.Authorization)?.requestHeaders.Authorization,
        includeSensitiveValues: exportSettings.includeAuthorization,
      });
      downloadJsonFile(environment, "devtrace-postman-environment.json");
    }

    setExportOpen(false);
  }

  function handleGenerateDocumentation() {
    const selected = getSelectedRequests();
    if (selected.length === 0) {
      alert("Select at least one API request.");
      return;
    }

    const markdown = generateApiDocumentation(selected);
    downloadTextFile(markdown, "devtrace-api-documentation.md");
  }

  return (
    <div className="app">
      <header className="header">
        <div>
          <h1>DevTrace</h1>
          <span>Frontend API Debugger</span>
        </div>

        <div className="header-actions">
          <button className={isCapturing ? "recording" : ""} onClick={() => setIsCapturing((previous) => !previous)}>
            {isCapturing ? "● Pause" : "■ Resume"}
          </button>
          <button onClick={() => setExportOpen(true)}>Export</button>
          <button onClick={selectAllFiltered}>
            {filteredRequests.length > 0 && filteredRequests.every((request) => selectedRequests.has(request.id)) ? "Deselect All" : "Select All"}
          </button>
        </div>
      </header>

      <div className="toolbar">
        <div className="search-container">
          <input
            type="text"
            placeholder="Search API, headers, tokens, bodies..."
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
          />
          {searchQuery && (
            <button className="clear-search" onClick={() => setSearchQuery("")}>
              ×
            </button>
          )}
        </div>

        <select value={methodFilter} onChange={(event) => setMethodFilter(event.target.value)}>
          {METHOD_OPTIONS.map((method) => (
            <option key={method} value={method}>
              {method === "ALL" ? "All Methods" : method}
            </option>
          ))}
        </select>

        <button onClick={() => setViewMode((previous) => (previous === "list" ? "group" : "list"))}>
          {viewMode === "list" ? "List View" : "Grouped View"}
        </button>

        <button onClick={clearAll}>Clear</button>

        <select
          aria-label="Capture limit"
          value={captureLimit}
          onChange={(event) => setCaptureLimit(Number(event.target.value))}
        >
          <option value={100}>Last 100</option>
          <option value={500}>Last 500</option>
          <option value={1000}>Last 1000</option>
        </select>
      </div>

      <main className="content">
        <section className="request-list">
          <div className="list-header">
            <span className="list-check" aria-hidden="true" />
            <span>Method</span>
            <span>Endpoint</span>
            <span>Status</span>
            <span>Time</span>
          </div>

          {viewMode === "group" ? (
            groupedRequests.length === 0 ? (
              <div className="empty-state">
                <p>No requests match this filter.</p>
              </div>
            ) : (
              groupedRequests.map((group) => (
                <div key={group.name} className="grouped-section">
                  <div className="group-header">{group.name}</div>
                  {group.requests.map((request) => (
                    <div
                      key={request.id}
                      className={`request-row ${selectedRequest?.id === request.id ? "selected" : ""}`}
                      onClick={() => setSelectedRequest(request)}
                    >
                      <input
                        type="checkbox"
                        checked={selectedRequests.has(request.id)}
                        onChange={(event) => {
                          event.stopPropagation();
                          toggleRequest(request.id);
                        }}
                        onClick={(event) => event.stopPropagation()}
                      />
                      <span className={`method ${request.method.toLowerCase()}`}>{request.method}</span>
                      <span className="endpoint" title={request.url}>{request.url}</span>
                      <span className={`status-pill ${getStatusTone(request.status)}`}>{request.status ?? "-"}</span>
                      <span>{Math.round(request.duration ?? 0)}ms</span>
                    </div>
                  ))}
                </div>
              ))
            )
          ) : filteredRequests.map((request) => (
            <div
              key={request.id}
              className={`request-row ${selectedRequest?.id === request.id ? "selected" : ""}`}
              onClick={() => setSelectedRequest(request)}
            >
              <input
                type="checkbox"
                checked={selectedRequests.has(request.id)}
                onChange={(event) => {
                  event.stopPropagation();
                  toggleRequest(request.id);
                }}
                onClick={(event) => event.stopPropagation()}
              />
              <span className={`method ${request.method.toLowerCase()}`}>{request.method}</span>
              <span className="endpoint" title={request.url}>{request.url}</span>
              <span className={`status-pill ${getStatusTone(request.status)}`}>{request.status ?? "-"}</span>
              <span>{Math.round(request.duration ?? 0)}ms</span>
            </div>
          ))}

          {filteredRequests.length === 0 && (
            <div className="empty-state">
              {requests.length === 0 ? (
                <>
                  <p>No API requests captured</p>
                  <small>Reload the inspected page or interact with the application.</small>
                </>
              ) : (
                <>
                  <p>No {methodFilter === "ALL" ? "matching" : methodFilter} requests found</p>
                  <small>Try adjusting the filter or search term.</small>
                </>
              )}
            </div>
          )}
        </section>

        <section className="details">
          {selectedRequest ? (
            <div className="request-details">
              <div className="details-header-row">
                <div>
                  <div className="detail-badges">
                    <span className={`method-badge ${selectedRequest.method.toLowerCase()}`}>{selectedRequest.method}</span>
                    <span className={`status-pill ${getStatusTone(selectedRequest.status)}`}>
                      {selectedRequest.status ?? "-"} {selectedRequest.statusText ?? ""}
                    </span>
                  </div>
                  <h2>{selectedRequest.url}</h2>
                </div>
                <div className="details-actions">
                  <button onClick={() => copyText(generateCurlCommand(selectedRequest, { includeSensitiveData: showSensitiveValues }))}>Copy cURL</button>
                  <button onClick={() => copyText(buildRequestCopyText(selectedRequest, showSensitiveValues))}>Copy Request</button>
                  <button onClick={() => copyText(selectedRequest.responseBody ?? "")}>Copy Response</button>
                  <button onClick={() => replayRequest(selectedRequest)}>Replay</button>
                </div>
              </div>
              {replayStatus && <div className="replay-status" role="status">{replayStatus}</div>}

              <div className="tabs" role="tablist">
                {DETAIL_TABS.map((tab) => (
                  <button
                    key={tab}
                    className={activeTab === tab ? "tab active" : "tab"}
                    onClick={() => setActiveTab(tab)}
                  >
                    {tab}
                  </button>
                ))}
              </div>

              {activeTab === "Overview" && (
                <div className="detail-panel">
                  <div className="overview-grid">
                    <div><strong>Method</strong><span>{selectedRequest.method}</span></div>
                    <div><strong>URL</strong><span>{selectedRequest.url}</span></div>
                    <div><strong>Status</strong><span>{selectedRequest.status ?? "-"}</span></div>
                    <div><strong>Status text</strong><span>{selectedRequest.statusText ?? "-"}</span></div>
                    <div><strong>Duration</strong><span>{Math.round(selectedRequest.duration ?? 0)}ms</span></div>
                    <div><strong>Resource type</strong><span>{selectedRequest.resourceType ?? "-"}</span></div>
                    <div><strong>Timestamp</strong><span>{new Date(selectedRequest.startTime).toLocaleString()}</span></div>
                  </div>
                </div>
              )}

              {activeTab === "Headers" && (
                <div className="detail-panel">
                  <div className="header-pair-grid">
                    <div>
                      <h3>Request Headers</h3>
                      <div className="header-list">
                        {Object.entries(selectedRequest.requestHeaders ?? {}).length === 0 ? (
                          <div className="empty-inline">No request headers captured.</div>
                        ) : (
                          Object.entries(selectedRequest.requestHeaders ?? {}).map(([key, value]) => {
                            const isSensitive = isSensitiveHeader(key);
                            const displayValue = getHeaderDisplayValue(key, value, showSensitiveValues || !isSensitive);
                            return (
                              <div key={key} className={`header-row ${isSensitive ? "sensitive" : ""}`}>
                                <span>{key}</span>
                                <code>{displayValue}</code>
                                <button onClick={() => copyText(value)}>{isSensitive && !showSensitiveValues ? "Copy masked" : "Copy"}</button>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>

                    <div>
                      <h3>Response Headers</h3>
                      <div className="header-list">
                        {Object.entries(selectedRequest.responseHeaders ?? {}).length === 0 ? (
                          <div className="empty-inline">No response headers captured.</div>
                        ) : (
                          Object.entries(selectedRequest.responseHeaders ?? {}).map(([key, value]) => {
                            const isSensitive = isSensitiveHeader(key);
                            const displayValue = getHeaderDisplayValue(key, value, showSensitiveValues || !isSensitive);
                            return (
                              <div key={key} className={`header-row ${isSensitive ? "sensitive" : ""}`}>
                                <span>{key}</span>
                                <code>{displayValue}</code>
                                <button onClick={() => copyText(value)}>{isSensitive && !showSensitiveValues ? "Copy masked" : "Copy"}</button>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === "Request" && (
                <div className="detail-panel">
                  <div className="request-meta-row">
                    <strong>Request URL</strong>
                    <span>{selectedRequest.url}</span>
                  </div>
                  <div className="request-meta-row">
                    <strong>Content Type</strong>
                    <span>{selectedRequest.requestHeaders["Content-Type"] ?? "-"}</span>
                  </div>
                  <div className="code-actions">
                    <button onClick={() => copyText(JSON.stringify(selectedRequest.requestHeaders ?? {}, null, 2))}>Copy JSON</button>
                    <button onClick={() => copyText(selectedRequest.requestBody ?? "")}>Copy Body</button>
                  </div>
                  <pre>{selectedRequest.requestBody ? formatJsonValue(selectedRequest.requestBody) : "No request body."}</pre>
                </div>
              )}

              {activeTab === "Response" && (
                <div className="detail-panel">
                  <div className="code-actions">
                    <button onClick={() => copyText(selectedRequest.responseBody ?? "")}>Copy Response</button>
                  </div>
                  <pre>{selectedRequest.responseBody ? formatJsonValue(selectedRequest.responseBody) : "No response body."}</pre>
                </div>
              )}

              {activeTab === "Auth" && (
                <div className="detail-panel">
                  <div className="auth-header-row">
                    <strong>Token detection</strong>
                    <button onClick={() => setShowSensitiveValues((previous) => !previous)}>
                      {showSensitiveValues ? "Hide sensitive" : "Show sensitive"}
                    </button>
                  </div>

                  {selectedRequestTokens.length === 0 ? (
                    <div className="empty-inline">No authentication tokens detected.</div>
                  ) : (
                    selectedRequestTokens.map((token, index) => {
                      const valueToDisplay = showSensitiveValues ? token.value : maskSensitiveValue(token.value);
                      return (
                        <div key={`${token.name}-${index}`} className="auth-card">
                          <div className="auth-title-row">
                            <strong>{token.name}</strong>
                            <span className="token-kind">{token.kind}</span>
                          </div>
                          <div className="token-value">{valueToDisplay}</div>
                          {token.jwt && (
                            <div className="jwt-details">
                              <div><strong>Algorithm</strong><span>{token.jwt.algorithm ?? "-"}</span></div>
                              <div><strong>Token type</strong><span>{token.jwt.tokenType ?? "-"}</span></div>
                              <div><strong>Subject</strong><span>{token.jwt.subject ?? "-"}</span></div>
                              <div><strong>Issuer</strong><span>{token.jwt.issuer ?? "-"}</span></div>
                              <div><strong>Issued At</strong><span>{token.jwt.issuedAt ? new Date(token.jwt.issuedAt * 1000).toLocaleString() : "-"}</span></div>
                              <div><strong>Expiration</strong><span>{formatJwtExpiration(token.jwt.expiration)}</span></div>
                              <div><strong>Role</strong><span>{String(token.jwt.role ?? "-")}</span></div>
                              <pre>{JSON.stringify(token.jwt.payload, null, 2)}</pre>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              <div className="footer-actions">
                <button onClick={() => setSelectedRequest(null)}>Close details</button>
                <button onClick={handleGenerateDocumentation}>Generate docs</button>
              </div>
            </div>
          ) : (
            <div className="empty-details">
              <p>Select a request to inspect it</p>
              <small>Request details, auth metadata, and export actions will appear here.</small>
            </div>
          )}
        </section>
      </main>

      {exportOpen && (
        <div className="modal-backdrop" onClick={() => setExportOpen(false)}>
          <div className="modal" onClick={(event) => event.stopPropagation()}>
            <h3>Export API Collection</h3>
            <p>Selected: {getSelectedRequests().length}</p>

            <div className="modal-section">
              <label><input type="checkbox" checked={exportSettings.groupByApi} onChange={(event) => setExportSettings((previous) => ({ ...previous, groupByApi: event.target.checked }))} /> Group requests by API</label>
              <label><input type="checkbox" checked={exportSettings.replaceHostWithBaseUrl} onChange={(event) => setExportSettings((previous) => ({ ...previous, replaceHostWithBaseUrl: event.target.checked }))} /> Replace host with {"{{baseUrl}}"}</label>
              <label><input type="checkbox" checked={exportSettings.useTokenVariable} onChange={(event) => setExportSettings((previous) => ({ ...previous, useTokenVariable: event.target.checked }))} /> Use {"{{token}}"} for Bearer authentication</label>
            </div>

            <div className="modal-section">
              <h4>Sensitive Data</h4>
              <label><input type="checkbox" checked={exportSettings.includeAuthorization} onChange={(event) => setExportSettings((previous) => ({ ...previous, includeAuthorization: event.target.checked }))} /> Include Authorization tokens</label>
              <label><input type="checkbox" checked={exportSettings.includeCookies} onChange={(event) => setExportSettings((previous) => ({ ...previous, includeCookies: event.target.checked }))} /> Include Cookies</label>
              <label><input type="checkbox" checked={exportSettings.includeApiKeys} onChange={(event) => setExportSettings((previous) => ({ ...previous, includeApiKeys: event.target.checked }))} /> Include API Keys</label>
            </div>

            <div className="modal-section">
              <h4>Formats</h4>
              <label><input type="radio" name="format" checked={exportSettings.format === "collection"} onChange={() => setExportSettings((previous) => ({ ...previous, format: "collection" }))} /> Postman Collection</label>
              <label><input type="radio" name="format" checked={exportSettings.format === "collection+environment"} onChange={() => setExportSettings((previous) => ({ ...previous, format: "collection+environment" }))} /> Postman Collection + Environment</label>
            </div>

            <div className="modal-actions">
              <button onClick={() => setExportOpen(false)}>Cancel</button>
              <button className="primary" onClick={handleDownloadCollection}>Export</button>
            </div>
          </div>
        </div>
      )}

      <div className="status-bar">
        <span>Showing {filteredRequests.length} of {requests.length} requests</span>
      </div>
    </div>
  );
}

export default App;
