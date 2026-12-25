import type { AddressInfo } from 'node:net';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { RatoAck, RatoRoomView, RatoSession } from '@cdi/shared/games';
import { sumRatoCards } from '@cdi/shared/games';
import { io, type Socket } from 'socket.io-client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../../app.js';

const cleanups: Array<() => Promise<void> | void> = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

async function startServer(graceMs = 60_000): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'rato-'));
  await fs.writeFile(path.join(dir, 'index.html'), '<!doctype html>');
  const app = await buildApp({
    webDistDir: dir,
    telemetryDir: path.join(dir, 'telemetry'),
    rato: { graceMs, sweepIntervalMs: 30 },
  });
  await app.listen({ port: 0, host: '127.0.0.1' });
  cleanups.push(async () => {
    await app.close();
    await fs.rm(dir, { recursive: true, force: true });
  });
  return `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`;
}

class Phone {
  readonly views: RatoRoomView[] = [];
  readonly events: string[] = [];
  private constructor(readonly socket: Socket) {
    socket.on('state', (view: RatoRoomView) => this.views.push(view));
    socket.on('evicted', () => this.events.push('evicted'));
  }
  static async open(url: string): Promise<Phone> {
    const socket = io(`${url}/rato`, { transports: ['websocket'], forceNew: true });
    const phone = new Phone(socket);
    cleanups.push(() => void socket.disconnect());
    await new Promise<void>((resolve) => socket.on('connect', () => resolve()));
    return phone;
  }
  get view(): RatoRoomView {
    return this.views[this.views.length - 1]!;
  }
  send<T = null>(event: string, payload: unknown = {}): Promise<RatoAck<T>> {
    return this.socket.timeout(2000).emitWithAck(event, payload) as Promise<RatoAck<T>>;
  }
  async enter(event: 'create' | 'join' | 'resume', payload: unknown): Promise<RatoSession> {
    const response = await this.send<RatoSession>(event, payload);
    if (!response.ok) throw new Error(response.message);
    return response.data;
  }
}

async function openTable(graceMs?: number) {
  const url = await startServer(graceMs);
  const ana = await Phone.open(url);
  const session = await ana.enter('create', { pseudo: 'Ana' });
  const bob = await Phone.open(url);
  const bobSession = await bob.enter('join', { roomCode: session.roomCode, pseudo: 'ana' });
  await vi.waitFor(() => expect(ana.view.players).toHaveLength(2));
  return { url, ana, bob, session, bobSession };
}

/** Joue la plus petite carte possible, ou passe si tout est trop haut. */
async function playLowest(phone: Phone): Promise<string[]> {
  const { hand, trumps, turn } = phone.view;
  const lowest = [...hand].sort((a, b) => a.numericValue - b.numericValue)[0]!;
  const cardIds = lowest.numericValue <= sumRatoCards(trumps) ? [lowest.id] : [];
  expect(await phone.send('play', { turn, cardIds })).toMatchObject({ ok: true });
  return cardIds;
}

describe('Salon du rato', () => {
  it('opens a 5-character room and only lets the host start with 2 players', async () => {
    const { ana, bob, session } = await openTable();
    expect(session.roomCode).toMatch(/^[A-HJ-NP-Z2-9]{5}$/);
    expect(ana.view.players.map((player) => player.pseudo)).toEqual(['Ana', 'ana 2']);
    expect(await bob.send('start')).toMatchObject({ ok: false, code: 'NOT_HOST' });
    expect(await ana.send('start')).toMatchObject({ ok: true });
    await vi.waitFor(() => expect(bob.view.hand).toHaveLength(3));
  });

  it('never sends a hand or a pending choice to someone else', async () => {
    const { ana, bob } = await openTable();
    await ana.send('start');
    await vi.waitFor(() => expect(bob.view.hand).toHaveLength(3));
    const secret = ana.view.hand.map((card) => card.id);
    const { turn } = ana.view;
    await playLowest(ana);
    await vi.waitFor(() =>
      expect(bob.view.players.find((player) => player.id === ana.view.you)?.hasPlayed).toBe(true),
    );
    expect(bob.view).toMatchObject({ turn, step: 'choose', plays: null });
    const received = JSON.stringify(bob.views);
    for (const id of secret) expect(received).not.toContain(`"${id}"`);
    expect(received).not.toContain('token');
  });

  it('plays full rounds, and refuses late or invalid messages', async () => {
    const { ana, bob } = await openTable();
    await ana.send('start');
    await vi.waitFor(() => expect(bob.view.hand).toHaveLength(3));
    for (const payload of [null, 'x', { turn: 1, cardIds: 'x' }, { turn: 1, cardIds: [1] }]) {
      expect((await ana.send('play', payload)).ok).toBe(false);
    }
    let rounds = 0;
    for (let i = 0; i < 40 && rounds < 5; i += 1) {
      const { turn } = ana.view;
      await playLowest(ana);
      await playLowest(bob);
      await vi.waitFor(() => expect(ana.view.turn > turn || ana.view.step !== 'choose').toBe(true));
      if (ana.view.step === 'tie') {
        await bob.send('tie', { turn, playerId: ana.view.tied[0] });
        await vi.waitFor(() => expect(ana.view.step).toBe('reveal'));
      }
      if (ana.view.step === 'reveal') {
        expect(Object.keys(ana.view.plays ?? {})).toHaveLength(2);
        rounds += 1;
        expect((await bob.send('next', { turn })).ok).toBe(true);
        expect((await ana.send('next', { turn })).ok).toBe(false);
      }
      await vi.waitFor(() => {
        expect(ana.view.turn).toBe(turn + 1);
        expect(bob.view.turn).toBe(turn + 1);
      });
      expect(bob.view.hand).toHaveLength(3);
    }
    expect(rounds).toBe(5);
  });

  it('gives the seat and hand back after a cut, and evicts the older tab', async () => {
    const { url, ana, bob, session, bobSession } = await openTable();
    await ana.send('start');
    await vi.waitFor(() => expect(bob.view.hand).toHaveLength(3));
    const { hand, you } = bob.view;
    bob.socket.disconnect();
    await vi.waitFor(() => expect(ana.view.players[1]?.isConnected).toBe(false));
    const back = await Phone.open(url);
    await back.enter('resume', bobSession);
    await vi.waitFor(() => expect(back.view).toMatchObject({ hand, you }));
    const other = await Phone.open(url);
    await other.enter('resume', bobSession);
    await vi.waitFor(() => expect(back.events).toEqual(['evicted']));
    expect(await back.send('play', { turn: 1, cardIds: [] })).toMatchObject({ ok: false });
    const thief = await Phone.open(url);
    const stolen = { roomCode: session.roomCode, token: 'x'.repeat(32) };
    expect(await thief.send('resume', stolen)).toMatchObject({ ok: false, code: 'SESSION_EXPIRED' });
  });

  it('lets someone join mid-game, and unblocks the table when a player is gone', async () => {
    const { url, ana, bob, session } = await openTable();
    await ana.send('start');
    const cleo = await Phone.open(url);
    await cleo.enter('join', { roomCode: session.roomCode, pseudo: 'Cleo' });
    await vi.waitFor(() => expect(cleo.view.hand).toHaveLength(3));
    expect(await ana.send('kick', { playerId: cleo.view.you })).toMatchObject({ ok: false });
    // L'hôte part : le suivant prend le relais et peut retirer l'absent.
    const anaId = ana.view.you;
    ana.socket.disconnect();
    await vi.waitFor(() => expect(bob.view.hostId).toBe(bob.view.you));
    expect(await bob.send('kick', { playerId: anaId })).toMatchObject({ ok: true });
    await vi.waitFor(() => expect(cleo.view.players).toHaveLength(2));
  });

  it('removes an absent player after the grace delay', async () => {
    const { ana, bob } = await openTable(40);
    await ana.send('start');
    bob.socket.disconnect();
    await vi.waitFor(() => expect(ana.view).toMatchObject({ phase: 'waiting', hand: [] }));
    expect(ana.view.players).toHaveLength(1);
  });
});
