import { describe, expect, it } from 'vitest';
import {
  TAVERN_ZONES,
  clampPinToSafeFrame,
  projectScenePoint,
  projectSceneRect,
  resolvePinPositions,
} from './sceneProjection.js';

describe('sceneProjection', () => {
  it('keeps all 3 tavern pins cleanly inside HUD and dock safe bounds across mobile viewports', () => {
    const viewports = [
      { width: 375, height: 667 },
      { width: 390, height: 740 },
      { width: 430, height: 932 },
      { width: 480, height: 900 },
    ];
    const safeBounds = { top: 96, bottom: 108, left: 64, right: 64 };

    for (const vp of viewports) {
      for (const zone of TAVERN_ZONES) {
        const projected = projectScenePoint(zone.pin, vp);
        const clamped = clampPinToSafeFrame(projected, vp, safeBounds);
        expect(clamped.y).toBeGreaterThanOrEqual(safeBounds.top);
        expect(clamped.y).toBeLessThanOrEqual(vp.height - safeBounds.bottom);
        expect(clamped.x).toBeGreaterThanOrEqual(safeBounds.left);
        expect(clamped.x).toBeLessThanOrEqual(vp.width - safeBounds.right);

        const rect = projectSceneRect(zone.hitbox, vp);
        expect(rect.width).toBeGreaterThan(48);
        expect(rect.height).toBeGreaterThan(48);
      }
    }
  });

  it('prevents vertical pin overlap on compact 375x667 viewport', () => {
    const vp = { width: 375, height: 667 };
    const safeBounds = { top: 96, bottom: 108, left: 64, right: 64 };
    const positions = resolvePinPositions(TAVERN_ZONES, vp, safeBounds, 60);
    const ys = Object.values(positions)
      .map((p) => p.y)
      .sort((a, b) => a - b);
    expect(ys[1]! - ys[0]!).toBeGreaterThan(60);
    expect(ys[2]! - ys[1]!).toBeGreaterThan(60);
  });

  it('enforces minimum vertical separation including shadow and 8px gap on short landscape viewports', () => {
    const shortViewports = [
      { width: 480, height: 360 },
      { width: 667, height: 375 },
    ];
    const safeBounds = { top: 92, bottom: 98, left: 64, right: 64 };

    for (const vp of shortViewports) {
      const positions = resolvePinPositions(TAVERN_ZONES, vp, safeBounds, 60);
      const ys = Object.values(positions)
        .map((p) => p.y)
        .sort((a, b) => a - b);
      expect(ys[0]!).toBeGreaterThanOrEqual(safeBounds.top);
      expect(ys[2]!).toBeLessThanOrEqual(vp.height - safeBounds.bottom);
      expect(ys[1]! - ys[0]!).toBeGreaterThanOrEqual(60);
      expect(ys[2]! - ys[1]!).toBeGreaterThanOrEqual(60);
    }
  });
});
