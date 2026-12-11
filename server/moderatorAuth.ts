import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface StoredModeratorCodeRecord {
  id: string;
  label: string;
  salt: string;
  codeHash: string;
  active: boolean;
  createdAt: string;
  revokedAt?: string;
}

interface ModeratorCodesFile {
  version: 1;
  codes: StoredModeratorCodeRecord[];
}

export interface ModeratorAuthVerification {
  ok: boolean;
  codeId?: string;
  label?: string;
  error?: string;
}

const DEFAULT_CODES_FILE = path.resolve(__dirname, "moderator-codes.json");

export function normalizeAccessCode(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw.trim().toUpperCase().replace(/\s+/g, "");
}

export function hashAccessCode(normalizedCode: string, salt: string): string {
  return crypto
    .scryptSync(normalizedCode, salt, 32)
    .toString("hex");
}

function verifyHash(normalizedCode: string, salt: string, expectedHex: string): boolean {
  try {
    const computed = crypto.scryptSync(normalizedCode, salt, 32);
    const expected = Buffer.from(expectedHex, "hex");
    if (computed.length !== expected.length) return false;
    return crypto.timingSafeEqual(computed, expected);
  } catch {
    return false;
  }
}

export function generateSecureAccessCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // Ambiguous chars (0/O, 1/I) excluded
  const part = (len: number) => {
    let out = "";
    for (let i = 0; i < len; i++) {
      out += alphabet[crypto.randomInt(0, alphabet.length)];
    }
    return out;
  };
  return `UPS-${part(4)}-${part(4)}`;
}

export function createHashedRecord(
  label: string,
  plainCode?: string
): { record: StoredModeratorCodeRecord; plainCode: string } {
  const code = normalizeAccessCode(plainCode || generateSecureAccessCode());
  const salt = crypto.randomBytes(16).toString("hex");
  const record: StoredModeratorCodeRecord = {
    id: `mod-${crypto.randomBytes(4).toString("hex")}`,
    label: label.trim() || "Moderatör",
    salt,
    codeHash: hashAccessCode(code, salt),
    active: true,
    createdAt: new Date().toISOString(),
  };
  return { record, plainCode: code };
}

/**
 * Server-side moderator access code verifier.
 * Supports:
 * 1) Explicit in-memory list (used by automated tests)
 * 2) MODERATOR_ACCESS_CODES env var (comma-separated "Label:CODE" or "CODE")
 * 3) Local JSON file server/moderator-codes.json (gitignored, hot-reloaded on change so revocations apply immediately)
 *
 * Codes are NEVER bundled into or exposed to frontend source code.
 */
export class ModeratorAuthService {
  private filePath: string;
  private cachedMtimeMs = -1;
  private fileRecords: StoredModeratorCodeRecord[] = [];
  private envRecords: Array<{ id: string; label: string; plainCode: string }> = [];
  private memoryRecords: StoredModeratorCodeRecord[] | null = null;
  private generatedPilotPlainCodes: Array<{ id: string; label: string; code: string }> = [];

  constructor(options: {
    filePath?: string;
    initialRecords?: StoredModeratorCodeRecord[];
    envCodes?: string;
    autoBootstrapPilotCodes?: boolean;
  } = {}) {
    this.filePath = options.filePath ?? DEFAULT_CODES_FILE;

    if (options.initialRecords) {
      this.memoryRecords = options.initialRecords.map((r) => ({ ...r }));
      return;
    }

    const rawEnv = options.envCodes ?? process.env.MODERATOR_ACCESS_CODES;
    if (rawEnv && rawEnv.trim()) {
      this.parseEnvCodes(rawEnv);
    }

    if (fs.existsSync(this.filePath)) {
      this.reloadFileIfChanged();
    } else if (this.envRecords.length === 0 && options.autoBootstrapPilotCodes !== false) {
      this.bootstrapLocalPilotCodes();
    }
  }

  private parseEnvCodes(rawEnv: string): void {
    const entries = rawEnv
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    this.envRecords = entries.map((entry, idx) => {
      const colonIdx = entry.indexOf(":");
      if (colonIdx > 0) {
        const label = entry.slice(0, colonIdx).trim();
        const plainCode = normalizeAccessCode(entry.slice(colonIdx + 1));
        return { id: `env-${idx + 1}`, label, plainCode };
      }
      return {
        id: `env-${idx + 1}`,
        label: `Moderatör ${idx + 1}`,
        plainCode: normalizeAccessCode(entry),
      };
    });
  }

  private bootstrapLocalPilotCodes(): void {
    const labels = [
      "Program Ekibi 1",
      "Program Ekibi 2",
      "Moderatör 1",
      "Moderatör 2",
      "Moderatör 3",
    ];
    const records: StoredModeratorCodeRecord[] = [];
    const plainList: Array<{ id: string; label: string; code: string }> = [];

    for (const label of labels) {
      const { record, plainCode } = createHashedRecord(label);
      records.push(record);
      plainList.push({ id: record.id, label: record.label, code: plainCode });
    }

    const payload: ModeratorCodesFile = { version: 1, codes: records };
    fs.writeFileSync(this.filePath, JSON.stringify(payload, null, 2), "utf8");
    this.fileRecords = records;
    this.cachedMtimeMs = fs.statSync(this.filePath).mtimeMs;
    this.generatedPilotPlainCodes = plainList;
  }

  getBootstrappedPlainCodes(): Array<{ id: string; label: string; code: string }> {
    return this.generatedPilotPlainCodes;
  }

  private reloadFileIfChanged(): void {
    if (this.memoryRecords !== null) return;
    if (!fs.existsSync(this.filePath)) {
      this.fileRecords = [];
      this.cachedMtimeMs = -1;
      return;
    }
    try {
      const stat = fs.statSync(this.filePath);
      if (stat.mtimeMs !== this.cachedMtimeMs) {
        const parsed = JSON.parse(
          fs.readFileSync(this.filePath, "utf8")
        ) as ModeratorCodesFile;
        this.fileRecords = Array.isArray(parsed.codes) ? parsed.codes : [];
        this.cachedMtimeMs = stat.mtimeMs;
      }
    } catch {
      // Keep last valid list on transient read error
    }
  }

  verify(rawAccessCode: unknown): ModeratorAuthVerification {
    const normalized = normalizeAccessCode(rawAccessCode);
    if (normalized.length < 6) {
      return {
        ok: false,
        error: "Geçersiz moderatör erişim kodu. Program ekibinden aldığın kodu kontrol et.",
      };
    }

    // 1. In-memory records (used for isolated tests & dynamic revoke testing)
    if (this.memoryRecords !== null) {
      for (const rec of this.memoryRecords) {
        if (verifyHash(normalized, rec.salt, rec.codeHash)) {
          if (!rec.active) {
            return {
              ok: false,
              error: "Bu moderatör erişim kodu iptal edilmiş.",
            };
          }
          return { ok: true, codeId: rec.id, label: rec.label };
        }
      }
      return {
        ok: false,
        error: "Moderatör erişim kodu doğrulanamadı.",
      };
    }

    // 2. Environment-configured codes
    for (const rec of this.envRecords) {
      const a = Buffer.from(normalized);
      const b = Buffer.from(rec.plainCode);
      if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
        return { ok: true, codeId: rec.id, label: rec.label };
      }
    }

    // 3. Hot-reloaded local file codes (supports instant revoke without restart)
    this.reloadFileIfChanged();
    for (const rec of this.fileRecords) {
      if (verifyHash(normalized, rec.salt, rec.codeHash)) {
        if (!rec.active) {
          return {
            ok: false,
            error: "Bu moderatör erişim kodu iptal edilmiş.",
          };
        }
        return { ok: true, codeId: rec.id, label: rec.label };
      }
    }

    return {
      ok: false,
      error: "Moderatör erişim kodu doğrulanamadı.",
    };
  }

  /**
   * Checks whether a previously verified codeId is still active (not revoked).
   */
  isCodeStillActive(codeId: string | undefined): boolean {
    if (!codeId) return false;
    if (codeId.startsWith("env-")) {
      return this.envRecords.some((r) => r.id === codeId);
    }
    if (this.memoryRecords !== null) {
      const rec = this.memoryRecords.find((r) => r.id === codeId);
      return Boolean(rec && rec.active);
    }
    this.reloadFileIfChanged();
    const rec = this.fileRecords.find((r) => r.id === codeId);
    return Boolean(rec && rec.active);
  }

  revokeById(codeId: string): boolean {
    if (this.memoryRecords !== null) {
      const rec = this.memoryRecords.find((r) => r.id === codeId);
      if (!rec) return false;
      rec.active = false;
      rec.revokedAt = new Date().toISOString();
      return true;
    }

    this.reloadFileIfChanged();
    const rec = this.fileRecords.find((r) => r.id === codeId);
    if (!rec) return false;
    rec.active = false;
    rec.revokedAt = new Date().toISOString();
    const payload: ModeratorCodesFile = { version: 1, codes: this.fileRecords };
    fs.writeFileSync(this.filePath, JSON.stringify(payload, null, 2), "utf8");
    this.cachedMtimeMs = fs.statSync(this.filePath).mtimeMs;
    return true;
  }

  addCode(label: string, customCode?: string): {
    record: StoredModeratorCodeRecord;
    plainCode: string;
  } {
    const created = createHashedRecord(label, customCode);
    if (this.memoryRecords !== null) {
      this.memoryRecords.push(created.record);
      return created;
    }

    this.reloadFileIfChanged();
    this.fileRecords.push(created.record);
    const payload: ModeratorCodesFile = { version: 1, codes: this.fileRecords };
    fs.writeFileSync(this.filePath, JSON.stringify(payload, null, 2), "utf8");
    this.cachedMtimeMs = fs.statSync(this.filePath).mtimeMs;
    return created;
  }

  listSafeMetadata(): Array<{
    id: string;
    label: string;
    active: boolean;
    createdAt: string;
    revokedAt?: string;
  }> {
    if (this.memoryRecords !== null) {
      return this.memoryRecords.map(({ id, label, active, createdAt, revokedAt }) => ({
        id,
        label,
        active,
        createdAt,
        revokedAt,
      }));
    }
    this.reloadFileIfChanged();
    return this.fileRecords.map(({ id, label, active, createdAt, revokedAt }) => ({
      id,
      label,
      active,
      createdAt,
      revokedAt,
    }));
  }
}
