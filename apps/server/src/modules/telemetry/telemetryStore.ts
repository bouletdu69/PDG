import fs from 'node:fs/promises';
import path from 'node:path';
import { TELEMETRY_RETENTION_DAYS, type TelemetryEvent } from '@cdi/shared/telemetry';

export interface TelemetryStoreOptions {
  dir: string;
  retentionDays?: number;
  now?: () => Date;
}

export interface TelemetryAppendResult {
  filePath: string;
  written: number;
}

export interface TelemetryStore {
  appendEvents(events: readonly TelemetryEvent[]): Promise<TelemetryAppendResult>;
  purgeExpiredFiles(referenceDate?: Date): Promise<number>;
}

const TELEMETRY_FILE_RE = /^telemetry-(\d{4})-(\d{2})-(\d{2})\.jsonl$/;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function formatUtcDay(date: Date): string {
  const year = String(date.getUTCFullYear()).padStart(4, '0');
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function parseUtcDayMidnight(yearStr: string, monthStr: string, dayStr: string): number | null {
  const year = Number.parseInt(yearStr, 10);
  const month = Number.parseInt(monthStr, 10);
  const day = Number.parseInt(dayStr, 10);
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return null;
  }
  const timestamp = Date.UTC(year, month - 1, day);
  const check = new Date(timestamp);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return timestamp;
}

export function createTelemetryStore(options: TelemetryStoreOptions): TelemetryStore {
  const resolvedDir = path.resolve(options.dir);
  const retentionDays = Math.max(TELEMETRY_RETENTION_DAYS, options.retentionDays ?? TELEMETRY_RETENTION_DAYS);
  const now = options.now ?? (() => new Date());
  let lastPurgeDay: string | null = null;

  async function purgeExpiredFiles(referenceDate: Date = now()): Promise<number> {
    let entries: string[];
    try {
      entries = await fs.readdir(resolvedDir);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        return 0;
      }
      throw error;
    }

    const todayMidnight = Date.UTC(
      referenceDate.getUTCFullYear(),
      referenceDate.getUTCMonth(),
      referenceDate.getUTCDate(),
    );
    let deleted = 0;

    for (const entry of entries) {
      const match = TELEMETRY_FILE_RE.exec(entry);
      if (!match || !match[1] || !match[2] || !match[3]) {
        continue;
      }
      const fileMidnight = parseUtcDayMidnight(match[1], match[2], match[3]);
      if (fileMidnight === null) {
        continue;
      }
      const ageDays = Math.floor((todayMidnight - fileMidnight) / MS_PER_DAY);
      if (ageDays > retentionDays) {
        try {
          await fs.unlink(path.join(resolvedDir, entry));
          deleted += 1;
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
            throw error;
          }
        }
      }
    }

    return deleted;
  }

  async function appendEvents(events: readonly TelemetryEvent[]): Promise<TelemetryAppendResult> {
    await fs.mkdir(resolvedDir, { recursive: true });

    const currentDate = now();
    const today = formatUtcDay(currentDate);
    if (lastPurgeDay !== today) {
      await purgeExpiredFiles(currentDate);
      lastPurgeDay = today;
    }

    const filePath = path.join(resolvedDir, `telemetry-${today}.jsonl`);
    const lines = events.map((event) => `${JSON.stringify(event)}\n`).join('');
    await fs.appendFile(filePath, lines, 'utf8');

    return {
      filePath,
      written: events.length,
    };
  }

  return {
    appendEvents,
    purgeExpiredFiles,
  };
}
