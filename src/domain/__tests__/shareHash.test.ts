import { describe, expect, it } from 'vitest';
import {
  createDemoStreetState,
  decodeStreetShareHash,
  detectInitialUrlMode,
  encodeStreetShareHash,
} from '../shareHash';

function toBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(token: string): string {
  const padded = token.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((token.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder('utf-8').decode(bytes);
}

describe('shareHash: #v= encoding, privacy, XSS defense & corruption fallback', () => {
  const now = new Date(2026, 11, 9, 21, 30, 0);

  it('round-trips compact #v= payload and strictly omits all MemoNotes', () => {
    const demo = createDemoStreetState(now, 'zh-TW');
    expect(demo.memos.length).toBeGreaterThan(0);

    const hash = encodeStreetShareHash(demo, { timeOfDay: 21.5, isRaining: true });
    expect(hash.startsWith('#v=')).toBe(true);
    expect(hash.length).toBeLessThan(340);

    // Ensure no secret memo content leaked into the raw encoded string
    const rawJson = fromBase64Url(hash.slice(3));
    expect(rawJson).not.toContain('加班好累');
    expect(rawJson).not.toContain('公佈欄');

    const decoded = decodeStreetShareHash(hash, 'zh-TW');
    expect(decoded.ok).toBe(true);
    expect(decoded.fallbackToDemo).toBe(false);
    expect(decoded.state.shops).toHaveLength(3);
    expect(decoded.state.memos).toEqual([]);
    expect(decoded.timeOfDay).toBe(21.5);
    expect(decoded.isRaining).toBe(true);
  });

  it('strips XSS payloads from street and shop names during encode and decode', () => {
    const demo = createDemoStreetState(now, 'en');
    const malicious = {
      ...demo,
      streetName: '<script>alert(1)</script>Alley',
      shops: [{ ...demo.shops[0], name: '<img src=x onerror=alert(1)>Cafe' }],
    };

    const hash = encodeStreetShareHash(malicious);
    const decoded = decodeStreetShareHash(hash, 'en');
    expect(decoded.ok).toBe(true);
    expect(decoded.state.streetName).not.toContain('<');
    expect(decoded.state.streetName).not.toContain('>');
    expect(decoded.state.shops[0].name).not.toContain('<');
    expect(decoded.state.shops[0].name).not.toContain('>');
  });

  it('falls back seamlessly to localized demo street on truncated, corrupted, or invalid hashes', () => {
    const demo = createDemoStreetState(now, 'ja');
    const validHash = encodeStreetShareHash(demo);

    const badInputs = [
      validHash.slice(0, 14), // truncated mid-base64
      '#v=!!!not_base64!!!',
      '#v=',
      '#v=' + toBase64Url('{"v":2,"h":[]}'),
      '#v=' + toBase64Url('{"v":1,"s":"x","t":12,"h":[{"a":"invalid","l":1,"n":"x"}]}'),
      '#v=' + 'a'.repeat(2100),
    ];

    for (const input of badInputs) {
      const res = decodeStreetShareHash(input, 'ja');
      expect(res.ok).toBe(false);
      expect(res.fallbackToDemo).toBe(true);
      expect(res.state.streetName).toBe('あかり小路');
      expect(res.state.shops).toHaveLength(3);
    }
  });

  it('detects URL modes accurately (#v= -> visit, ?demo=1 -> demo, default -> app)', () => {
    expect(detectInitialUrlMode('', '#v=abc')).toEqual({ mode: 'visit', shareHash: '#v=abc' });
    expect(detectInitialUrlMode('?demo=1', '')).toEqual({ mode: 'demo', shareHash: null });
    expect(detectInitialUrlMode('?demo=true', '')).toEqual({ mode: 'demo', shareHash: null });
    expect(detectInitialUrlMode('?lang=ja', '')).toEqual({ mode: 'app', shareHash: null });
  });
});
