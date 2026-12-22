import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../../app.js';
import { createTelemetryStore } from './telemetryStore.js';

const NOW_ISO = '2026-12-22T23:00:00.000Z';

describe('POST /api/telemetry & JSONL store (E01-REQ-17 / 17.1 / 18 / INV-7)', () => {
  let webDir: string;
  let telemetryDir: string;
  let app: FastifyInstance;

  beforeAll(async () => {
    webDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cdi-tel-web-'));
    telemetryDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cdi-tel-data-'));
    await fs.writeFile(path.join(webDir, 'index.html'), '<!doctype html><html><body>ok</body></html>');

    app = await buildApp({
      webDistDir: webDir,
      telemetryDir,
      telemetryRateLimitMax: 50,
      telemetryNow: () => new Date('2026-12-22T23:05:00.000Z'),
      logger: false,
    });
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
    await fs.rm(webDir, { recursive: true, force: true });
    await fs.rm(telemetryDir, { recursive: true, force: true });
  });

  it('accepts application/json batches and writes anonymized game_launch JSONL lines', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/telemetry',
      headers: {
        'content-type': 'application/json',
        'x-forwarded-for': '198.51.100.7',
        cookie: 'session=should-never-be-logged',
      },
      payload: {
        events: [
          { event: 'session_start', timestamp: NOW_ISO },
          {
            event: 'game_launch',
            timestamp: NOW_ISO,
            gameSlug: 'le-99',
            zone: 'table_de_jeu',
            mode: 'jouable_multi',
          },
        ],
      },
    });

    expect(res.statusCode).toBe(202);
    expect(res.json()).toEqual({ accepted: 2 });

    const filePath = path.join(telemetryDir, 'telemetry-2026-12-22.jsonl');
    const content = await fs.readFile(filePath, 'utf8');
    const lines = content
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line) as Record<string, unknown>);

    expect(lines).toHaveLength(2);
    expect(lines[1]).toEqual({
      event: 'game_launch',
      timestamp: NOW_ISO,
      gameSlug: 'le-99',
      zone: 'table_de_jeu',
      mode: 'jouable_multi',
    });
    expect(content).not.toContain('198.51.100.7');
    expect(content).not.toContain('should-never-be-logged');
  });

  it('accepts text/plain JSON batches without HTTP 415 (sendBeacon fallback)', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/telemetry',
      headers: { 'content-type': 'text/plain; charset=utf-8' },
      payload: JSON.stringify({
        events: [
          {
            event: 'game_launch',
            timestamp: NOW_ISO,
            gameSlug: 'kinito',
            zone: 'table_de_jeu',
            mode: 'jouable_local',
          },
        ],
      }),
    });

    expect(res.statusCode).toBe(202);
    expect(res.json()).toEqual({ accepted: 1 });
  });

  it('returns 400 JSON error envelope on broken JSON and unknown PII fields', async () => {
    const brokenText = await app.inject({
      method: 'POST',
      url: '/api/telemetry',
      headers: { 'content-type': 'text/plain' },
      payload: '{broken',
    });
    expect(brokenText.statusCode).toBe(400);
    expect(brokenText.headers['content-type']).toContain('application/json');
    expect(brokenText.json()).toHaveProperty('error.code');

    const brokenJson = await app.inject({
      method: 'POST',
      url: '/api/telemetry',
      headers: { 'content-type': 'application/json' },
      payload: '{broken',
    });
    expect(brokenJson.statusCode).toBe(400);
    expect(brokenJson.headers['content-type']).toContain('application/json');
    expect(brokenJson.json()).toHaveProperty('error.code');

    const piiAttempt = await app.inject({
      method: 'POST',
      url: '/api/telemetry',
      headers: { 'content-type': 'application/json' },
      payload: {
        events: [
          {
            event: 'game_launch',
            timestamp: NOW_ISO,
            gameSlug: 'precho',
            zone: 'table_de_jeu',
            mode: 'jouable_local',
            ip: '203.0.113.1',
          },
        ],
      },
    });
    expect(piiAttempt.statusCode).toBe(400);
    expect(piiAttempt.json()).toEqual({
      error: {
        code: 'INVALID_PAYLOAD',
        message: 'Événements de télémétrie invalides.',
      },
    });
  });

  it('returns 429 RATE_LIMIT_EXCEEDED on burst requests', async () => {
    const burstApp = await buildApp({
      webDistDir: webDir,
      telemetryDir,
      telemetryRateLimitMax: 2,
      logger: false,
    });
    await burstApp.ready();

    try {
      const payload = { events: [{ event: 'session_start', timestamp: NOW_ISO }] };
      const r1 = await burstApp.inject({ method: 'POST', url: '/api/telemetry', payload });
      const r2 = await burstApp.inject({ method: 'POST', url: '/api/telemetry', payload });
      const r3 = await burstApp.inject({ method: 'POST', url: '/api/telemetry', payload });

      expect(r1.statusCode).toBe(202);
      expect(r2.statusCode).toBe(202);
      expect(r3.statusCode).toBe(429);
      expect(r3.json()).toEqual({
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Trop de requêtes. Réessaie dans un instant.',
        },
      });
    } finally {
      await burstApp.close();
    }
  });

  it('purges JSONL files strictly older than 30 days while retaining recent files', async () => {
    const retentionDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cdi-tel-ret-'));
    try {
      const expired = path.join(retentionDir, 'telemetry-2026-11-21.jsonl'); // 31 days before 2026-12-22
      const boundary = path.join(retentionDir, 'telemetry-2026-11-22.jsonl'); // exactly 30 days
      const recent = path.join(retentionDir, 'telemetry-2026-12-21.jsonl'); // 1 day
      const unrelated = path.join(retentionDir, 'keep-me.txt');

      await Promise.all([
        fs.writeFile(expired, '{}\n'),
        fs.writeFile(boundary, '{}\n'),
        fs.writeFile(recent, '{}\n'),
        fs.writeFile(unrelated, 'ok'),
      ]);

      const store = createTelemetryStore({
        dir: retentionDir,
        now: () => new Date('2026-12-22T12:00:00.000Z'),
      });
      await store.appendEvents([{ event: 'session_start', timestamp: NOW_ISO }]);

      const remaining = (await fs.readdir(retentionDir)).sort();
      expect(remaining).toEqual([
        'keep-me.txt',
        'telemetry-2026-11-22.jsonl',
        'telemetry-2026-12-21.jsonl',
        'telemetry-2026-12-22.jsonl',
      ]);
    } finally {
      await fs.rm(retentionDir, { recursive: true, force: true });
    }
  });

  it('returns 500 JSON envelope without crashing when write fails', async () => {
    const blockerFile = path.join(os.tmpdir(), `cdi-tel-blocker-${Date.now()}`);
    await fs.writeFile(blockerFile, 'not a dir');
    const failingApp = await buildApp({
      webDistDir: webDir,
      telemetryDir: blockerFile,
      logger: false,
    });
    await failingApp.ready();

    try {
      const res = await failingApp.inject({
        method: 'POST',
        url: '/api/telemetry',
        payload: { events: [{ event: 'session_start', timestamp: NOW_ISO }] },
      });
      expect(res.statusCode).toBe(500);
      expect(res.json()).toEqual({
        error: {
          code: 'TELEMETRY_WRITE_ERROR',
          message: "Impossible d'enregistrer la télémétrie.",
        },
      });
    } finally {
      await failingApp.close();
      await fs.rm(blockerFile, { force: true });
    }
  });
});
