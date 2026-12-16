import crypto from 'node:crypto';

export function computeLineSignature(rawBody, channelSecret) {
  const payload = Buffer.isBuffer(rawBody)
    ? rawBody
    : rawBody instanceof Uint8Array
      ? Buffer.from(rawBody)
      : Buffer.from(String(rawBody || ''), 'utf8');

  return crypto
    .createHmac('sha256', String(channelSecret))
    .update(payload)
    .digest('base64');
}

export function verifyLineSignature(rawBody, signatureHeader, channelSecret) {
  const rawSig = Array.isArray(signatureHeader) ? signatureHeader[0] : signatureHeader;
  const sig = typeof rawSig === 'string' ? rawSig.trim() : '';
  const secret = typeof channelSecret === 'string' ? channelSecret : String(channelSecret || '');

  if (!sig || !secret) {
    return false;
  }

  const expected = computeLineSignature(rawBody, secret);
  const expectedBuf = Buffer.from(expected, 'utf8');
  const providedBuf = Buffer.from(sig, 'utf8');

  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

export async function readRawBody(req) {
  if (!req) {
    return Buffer.alloc(0);
  }

  if (Buffer.isBuffer(req.rawBody)) {
    return req.rawBody;
  }

  if (typeof req.rawBody === 'string') {
    return Buffer.from(req.rawBody, 'utf8');
  }

  if (Buffer.isBuffer(req.body)) {
    return req.body;
  }

  if (typeof req.body === 'string') {
    return Buffer.from(req.body, 'utf8');
  }

  if (typeof req[Symbol.asyncIterator] === 'function') {
    const chunks = [];
    for await (const chunk of req) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    if (chunks.length > 0) {
      return Buffer.concat(chunks);
    }
  }

  if (req.body && typeof req.body === 'object') {
    return Buffer.from(JSON.stringify(req.body), 'utf8');
  }

  return Buffer.alloc(0);
}
