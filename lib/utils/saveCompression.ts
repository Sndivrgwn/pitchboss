/**
 * Save Compression Utilities (GZIP via Web CompressionStream / DecompressionStream)
 * - Shrinks multi-nation World Edition career backups (~15-25 MB JSON) by ~85-90% (.json.gz)
 * - Auto-detects GZIP magic header (0x1f 0x8b) so plain legacy .json and .json.gz both import seamlessly.
 */

export function isGzipPayload(bytes: Uint8Array): boolean {
  return bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
}

async function collectStreamBytes(stream: ReadableStream<Uint8Array>): Promise<Uint8Array> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let totalLength = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      totalLength += value.byteLength;
    }
  }
  const merged = new Uint8Array(totalLength);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged;
}

export async function compressJsonToGzip(json: string): Promise<Uint8Array> {
  const inputBytes = new TextEncoder().encode(json);
  if (typeof CompressionStream === 'undefined') {
    // Graceful fallback in environments lacking CompressionStream: return plain UTF-8 bytes
    return inputBytes;
  }
  const cs = new CompressionStream('gzip');
  const writer = cs.writable.getWriter();
  void writer.write(inputBytes).then(() => writer.close());
  return collectStreamBytes(cs.readable);
}

export async function decompressSavePayload(
  input: string | ArrayBuffer | Uint8Array
): Promise<string> {
  if (typeof input === 'string') {
    return input;
  }
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (!isGzipPayload(bytes)) {
    return new TextDecoder('utf-8').decode(bytes);
  }
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('GZIP decompression is not supported in this runtime.');
  }
  const ds = new DecompressionStream('gzip');
  const writer = ds.writable.getWriter();
  // Copy into a plain ArrayBuffer-backed Uint8Array for strict BufferSource compatibility
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  void writer.write(copy).then(() => writer.close());
  const decompressedBytes = await collectStreamBytes(ds.readable);
  return new TextDecoder('utf-8').decode(decompressedBytes);
}
