const MAX_RESPONSE_BYTES = 1_000_000;
type RpcId = string | number;

export function serviceEndpoint(origin: string, path: string): string {
  if (!path.startsWith('/') || path.startsWith('//') || /[\\#]/.test(path)) {
    throw new Error('Expected a service-local request path');
  }
  const endpoint = new URL(origin + path);
  if (endpoint.origin !== origin || endpoint.username || endpoint.password) {
    throw new Error('Request origin differs from the service origin');
  }
  return endpoint.href;
}

export function serviceErrorCode(value: unknown, fallback: string): string {
  return typeof value === 'string' && /^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/.test(value) &&
    value.length <= 48 ? value : fallback;
}

/** Keep JSON replies bounded and select only the matching MCP response event. */
export async function readServiceResponse(response: Response, id?: RpcId) {
  if (!response.body) return {};
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  const sse = response.headers.get('content-type')?.split(';')[0]?.trim() === 'text/event-stream';
  let size = 0;
  let pending = '';
  let eventData: string[] = [];
  const matches = (value: any) => id === undefined || value?.jsonrpc === '2.0' && value.id === id;
  function finishEvent() {
    const data = eventData.join('\n');
    eventData = [];
    if (!data) return;
    const value = JSON.parse(data);
    if (matches(value)) return value;
  }

  try {
    while (true) {
      const {done, value} = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_RESPONSE_BYTES) throw new Error('Response exceeds client safety limit');
      pending += decoder.decode(value, {stream: true});
      if (!sse) continue;
      let newline = pending.indexOf('\n');
      while (newline >= 0) {
        const line = pending.slice(0, newline).replace(/\r$/, '');
        pending = pending.slice(newline + 1);
        if (line.startsWith('data:')) eventData.push(line.slice(5).replace(/^ /, ''));
        if (line === '') {
          const message = finishEvent();
          if (message !== undefined) return message;
        }
        newline = pending.indexOf('\n');
      }
    }
    pending += decoder.decode();
    if (sse) {
      if (pending.startsWith('data:')) eventData.push(pending.slice(5).replace(/^ /, ''));
      const message = finishEvent();
      if (message !== undefined) return message;
    } else if (pending.trim()) {
      const value = JSON.parse(pending);
      if (!response.ok || matches(value)) return value;
    }
    if (response.ok && id !== undefined) throw new Error('Matching MCP response missing');
    return {};
  } finally {
    // A matching SSE reply can finish before the server closes the stream.
    void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
