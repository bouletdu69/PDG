import { describe, expect, it } from 'vitest';
import {
  isValidLe99RoomCode,
  normalizeLe99RoomCode,
  validateLe99Pseudo,
} from '@cdi/shared/le99-client';
import { createSafeStorage, type KeyValueStorage } from '../../lib/storage.js';
import { buildQrSvgData, encodeQrMatrix, renderQrCodeSvgString } from './qrCodeSvg.js';
import {
  clearRoomToken,
  getRoomTokenStorageKey,
  readRoomToken,
  saveRoomToken,
} from './roomStorage.js';
import { createActionId, mapTerminalError, TERMINAL_ERROR_CODES } from './roomStore.js';

function createMemoryKv(): KeyValueStorage {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

describe('qrCodeSvg (pure TS Model 2 QR generator)', () => {
  it('encodes short and medium URLs across versions 1-4 with quiet zone 4 and valid finder patterns', () => {
    const v1 = encodeQrMatrix('K9PX');
    expect(v1.version).toBe(1);
    expect(v1.size).toBe(21);

    const v2 = encodeQrMatrix('https://cdi.bouletech.com');
    expect(v2.version).toBe(2);
    expect(v2.size).toBe(25);

    const v3 = encodeQrMatrix('https://cdi.bouletech.com/room/K9PX');
    expect(v3.version).toBe(3);
    expect(v3.size).toBe(29);

    const v4 = encodeQrMatrix('A'.repeat(60));
    expect(v4.version).toBe(4);
    expect(v4.size).toBe(33);

    // Finder pattern top-left corners are dark with white inner ring and 3x3 dark center
    expect(v3.modules[0]?.[0]).toBe(true);
    expect(v3.modules[1]?.[1]).toBe(false);
    expect(v3.modules[3]?.[3]).toBe(true);
    expect(v3.modules[6]?.[6]).toBe(true);

    // Timing pattern alternates
    expect(v3.modules[6]?.[8]).toBe(true);
    expect(v3.modules[6]?.[9]).toBe(false);
    expect(v3.modules[8]?.[6]).toBe(true);

    // Dark module at (size - 8, 8)
    expect(v3.modules[v3.size - 8]?.[8]).toBe(true);
  });

  it('produces crisp high-contrast SVG with zero external URLs and rejects payloads > 62 bytes', () => {
    const data = buildQrSvgData('https://cdi.bouletech.com/room/K9PX', { quietZone: 4 });
    expect(data.viewBoxSize).toBe(data.size + 8);
    expect(data.darkColor).toBe('#0E0B14');
    expect(data.lightColor).toBe('#FFFFFF');
    expect(data.pathD.length).toBeGreaterThan(200);

    const svg = renderQrCodeSvgString('https://cdi.bouletech.com/room/K9PX');
    expect(svg.startsWith('<svg ')).toBe(true);
    expect(svg).toContain('shape-rendering="crispEdges"');
    expect(svg).not.toContain('http://cdn');
    expect(svg).not.toContain('https://cdn');

    expect(() => encodeQrMatrix('X'.repeat(63))).toThrow(/trop long/);
  });
});

describe('roomStorage (room_token:{roomCode})', () => {
  it('stores, reads, expires and clears tokens using safeStorage fallback', () => {
    const storage = createSafeStorage({ local: createMemoryKv(), session: createMemoryKv() });
    expect(getRoomTokenStorageKey('k9px')).toBe('room_token:K9PX');

    saveRoomToken(
      'k9px',
      { token: 'tok-abc', playerId: 'p-1', pseudo: 'Sam' },
      storage,
      10_000,
    );
    expect(readRoomToken('K9PX', storage, 60_000, 20_000)).toEqual({
      token: 'tok-abc',
      playerId: 'p-1',
      pseudo: 'Sam',
      savedAt: 10_000,
    });

    // Expired token is removed
    expect(readRoomToken('K9PX', storage, 5_000, 20_000)).toBeNull();

    saveRoomToken(
      'AB23',
      { token: 'tok-xyz', playerId: 'p-2', pseudo: 'Lea' },
      storage,
      10_000,
    );
    clearRoomToken('AB23', storage);
    expect(readRoomToken('AB23', storage, 60_000, 11_000)).toBeNull();
  });
});

describe('roomStore & le99-client validators', () => {
  it('validates pseudos and room codes without Zod', () => {
    expect(validateLe99Pseudo('A').ok).toBe(false);
    expect(validateLe99Pseudo('  Sam  ')).toEqual({ ok: true, pseudo: 'Sam' });
    expect(validateLe99Pseudo('A'.repeat(17)).ok).toBe(false);

    expect(normalizeLe99RoomCode('k9i0o1px')).toBe('K9PX');
    expect(isValidLe99RoomCode('K9PX')).toBe(true);
    expect(isValidLe99RoomCode('K9IO')).toBe(false);
    expect(isValidLe99RoomCode('K9')).toBe(false);
  });

  it('maps terminal errors to explicit French UX states and generates valid actionIds', () => {
    expect(TERMINAL_ERROR_CODES.has('ROOM_NOT_FOUND')).toBe(true);
    expect(TERMINAL_ERROR_CODES.has('ROOM_EXPIRED')).toBe(true);
    expect(TERMINAL_ERROR_CODES.has('ROOM_ALREADY_STARTED')).toBe(true);
    expect(TERMINAL_ERROR_CODES.has('ROOM_FULL')).toBe(true);
    expect(TERMINAL_ERROR_CODES.has('ROOM_CAPACITY_REACHED')).toBe(true);

    expect(mapTerminalError('ROOM_NOT_FOUND', '').title).toBe("Ce salon n'est plus actif.");
    expect(mapTerminalError('ROOM_ALREADY_STARTED', '').title).toBe('Partie déjà lancée');
    expect(mapTerminalError('ROOM_FULL', '').title).toBe('Salon complet');

    const a1 = createActionId('play');
    const a2 = createActionId('play');
    expect(a1).not.toBe(a2);
    expect(a1).toMatch(/^[a-zA-Z0-9._:-]+$/);
  });
});
