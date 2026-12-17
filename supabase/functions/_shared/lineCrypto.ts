const encoder = new TextEncoder();

function toUint8Array(input: string | Uint8Array): Uint8Array {
  if (input instanceof Uint8Array) {
    return input;
  }
  return encoder.encode(String(input ?? ''));
}

function bytesToBase64(bytes: Uint8Array): string {
  const CHUNK_SIZE = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += CHUNK_SIZE) {
    const chunk = bytes.subarray(i, i + CHUNK_SIZE);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

export async function computeLineSignature(
  rawBody: string | Uint8Array,
  channelSecret: string
): Promise<string> {
  const payload = toUint8Array(rawBody);
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(String(channelSecret)),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signature = await crypto.subtle.sign('HMAC', key, payload as BufferSource);
  return bytesToBase64(new Uint8Array(signature));
}

export async function verifyLineSignature(
  rawBody: string | Uint8Array,
  signatureHeader: string | null | undefined,
  channelSecret: string
): Promise<boolean> {
  const sig = typeof signatureHeader === 'string' ? signatureHeader.trim() : '';
  const secret = typeof channelSecret === 'string' ? channelSecret : String(channelSecret ?? '');

  if (!sig || !secret) {
    return false;
  }

  const expected = await computeLineSignature(rawBody, secret);
  const a = encoder.encode(expected);
  const b = encoder.encode(sig);

  if (a.length !== b.length) {
    return false;
  }

  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i] ^ b[i];
  }

  return diff === 0;
}
