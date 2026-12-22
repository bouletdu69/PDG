import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from './app.js';
import { verifyStackTypes } from './stack-check.js';

describe('buildApp (Fastify SPA & exclusions)', () => {
  let tmpDir: string;
  let app: FastifyInstance;

  beforeAll(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cdi-server-test-'));
    await fs.mkdir(path.join(tmpDir, 'assets'), { recursive: true });
    await fs.writeFile(path.join(tmpDir, 'index.html'), '<!doctype html><html lang="fr"><body>La Taverne</body></html>');
    await fs.writeFile(path.join(tmpDir, 'manifest.webmanifest'), '{"name":"La Taverne"}');
    await fs.writeFile(path.join(tmpDir, 'sw.js'), '// service worker');
    await fs.writeFile(path.join(tmpDir, 'registerSW.js'), '// register sw');
    await fs.writeFile(path.join(tmpDir, 'assets', 'app-abc123.js'), 'console.log("ok");');

    app = await buildApp({ webDistDir: tmpDir, logger: false });
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it('compiles cross-stack types cleanly', () => {
    const check = verifyStackTypes();
    expect(check.schema.ok).toBe(true);
    expect(check.hasAuthType).toBe(true);
    expect(check.hasSocketType).toBe(true);
  });

  it('enables trustProxy on Fastify instance', async () => {
    const seen: { ip?: string; protocol?: string } = {};
    const proxyApp = await buildApp({ webDistDir: tmpDir, logger: false });
    proxyApp.get('/api/proxy-check', async (request) => {
      seen.ip = request.ip;
      seen.protocol = request.protocol;
      return { ip: request.ip, protocol: request.protocol };
    });
    await proxyApp.ready();
    try {
      const res = await proxyApp.inject({
        method: 'GET',
        url: '/api/proxy-check',
        headers: {
          'x-forwarded-for': '203.0.113.42',
          'x-forwarded-proto': 'https',
        },
      });
      expect(res.statusCode).toBe(200);
      expect(seen.ip).toBe('203.0.113.42');
      expect(seen.protocol).toBe('https');
    } finally {
      await proxyApp.close();
    }
  });

  it('serves GET / with HTML and Cache-Control: no-cache', async () => {
    const res = await app.inject({ method: 'GET', url: '/' });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('text/html');
    expect(res.headers['cache-control']).toBe('no-cache');
    expect(res.body).toContain('La Taverne');
  });

  it('serves SPA fallback on /room/ABCD with no-cache', async () => {
    const res = await app.inject({ method: 'GET', url: '/room/ABCD' });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('text/html');
    expect(res.headers['cache-control']).toBe('no-cache');
    expect(res.body).toContain('La Taverne');
  });

  it('returns 404 JSON envelope on /api/unknown', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/unknown' });
    expect(res.statusCode).toBe(404);
    expect(res.headers['content-type']).toContain('application/json');
    expect(res.json()).toEqual({
      error: {
        code: 'NOT_FOUND',
        message: 'Route API introuvable.',
      },
    });
  });

  it('excludes /socket.io/* from SPA fallback', async () => {
    const res = await app.inject({ method: 'GET', url: '/socket.io/test' });
    expect(res.statusCode).toBe(404);
    expect(res.headers['content-type']).toContain('application/json');
    expect(res.headers['content-type']).not.toContain('text/html');
  });

  it('returns 200 on /api/health', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/health' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: 'ok', service: 'cdi-app' });
  });

  it('serves /assets/* with immutable cache headers', async () => {
    const res = await app.inject({ method: 'GET', url: '/assets/app-abc123.js' });
    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control']).toBe('public, max-age=31536000, immutable');
  });

  it('serves manifest.webmanifest, sw.js and registerSW.js with no-cache', async () => {
    const manifestRes = await app.inject({ method: 'GET', url: '/manifest.webmanifest' });
    expect(manifestRes.statusCode).toBe(200);
    expect(manifestRes.headers['cache-control']).toBe('no-cache');

    const swRes = await app.inject({ method: 'GET', url: '/sw.js' });
    expect(swRes.statusCode).toBe(200);
    expect(swRes.headers['cache-control']).toBe('no-cache');

    const registerSwRes = await app.inject({ method: 'GET', url: '/registerSW.js' });
    expect(registerSwRes.statusCode).toBe(200);
    expect(registerSwRes.headers['cache-control']).toBe('no-cache');
  });

  it('does not fall back to HTML for missing static assets', async () => {
    const res = await app.inject({ method: 'GET', url: '/assets/does-not-exist.js' });
    expect(res.statusCode).toBe(404);
    expect(res.headers['content-type']).toContain('application/json');
  });

  it('keeps static assets and /api/health unthrottled while rate-limit remains available per route', async () => {
    const rlApp = await buildApp({ webDistDir: tmpDir, logger: false, rateLimitMax: 1 });
    rlApp.get(
      '/api/limited',
      { config: { rateLimit: { max: 1, timeWindow: '1 minute' } } },
      async () => ({ ok: true }),
    );
    await rlApp.ready();
    try {
      const h1 = await rlApp.inject({ method: 'GET', url: '/api/health' });
      const h2 = await rlApp.inject({ method: 'GET', url: '/api/health' });
      const a1 = await rlApp.inject({ method: 'GET', url: '/assets/app-abc123.js' });
      const a2 = await rlApp.inject({ method: 'GET', url: '/assets/app-abc123.js' });
      expect(h1.statusCode).toBe(200);
      expect(h2.statusCode).toBe(200);
      expect(a1.statusCode).toBe(200);
      expect(a2.statusCode).toBe(200);

      const l1 = await rlApp.inject({ method: 'GET', url: '/api/limited' });
      const l2 = await rlApp.inject({ method: 'GET', url: '/api/limited' });
      expect(l1.statusCode).toBe(200);
      expect(l2.statusCode).toBe(429);
      expect(l2.json()).toEqual({
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Trop de requêtes. Réessaie dans un instant.',
        },
      });
    } finally {
      await rlApp.close();
    }
  });
});
