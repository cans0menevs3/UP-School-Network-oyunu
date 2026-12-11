import crypto from "node:crypto";
import {
  AVATAR_COLORS,
  NICKNAME_ADJECTIVES,
  NICKNAME_ANIMALS,
} from "../shared/defaults.ts";
import type { AvatarId } from "../shared/types.ts";

/**
 * Strips HTML angle brackets, control characters, and normalizes whitespace.
 */
export function sanitizeText(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw
    .replace(/[\u0000-\u001F\u007F-\u009F\u200B-\u200D\uFEFF]/g, "")
    .replace(/[<>]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

const URL_PATTERN =
  /(https?:\/\/|www\.|[a-zA-Z0-9-]{2,}\.(com|net|org|io|co|tr|edu|gov|me|gg|ly|app|dev|xyz|info|tv|ai)(\/|\b)|t\.me\/|wa\.me\/|bit\.ly\/|linktr\.ee)/i;

const EMAIL_PATTERN = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/i;

const SOCIAL_HANDLE_PATTERN =
  /(^|\s)@[a-zA-Z0-9._]{2,}|\b(instagram|insta|ig|linkedin|twitter|tiktok|snapchat|whatsapp|telegram)\s*[:=\-@]/i;

const TR_PHONE_PATTERN =
  /(?:\+?90|0)?\s*5\d{2}[\s.\-()]?\d{3}[\s.\-()]?\d{2}[\s.\-()]?\d{2}/;

export function validateContentPrivacy(
  text: string
): { ok: true } | { ok: false; reason: string } {
  if (!text) {
    return { ok: false, reason: "Lütfen boş olmayan bir metin yaz." };
  }

  if (URL_PATTERN.test(text)) {
    return {
      ok: false,
      reason:
        "Kişisel gizlilik ve güvenlik için dış bağlantılar (link) paylaşılamaz.",
    };
  }

  if (EMAIL_PATTERN.test(text)) {
    return {
      ok: false,
      reason:
        "Kişisel gizliliğin için e-posta adresi paylaşılamaz.",
    };
  }

  const digitsOnly = text.replace(/\D/g, "");
  if (TR_PHONE_PATTERN.test(text) || digitsOnly.length >= 10) {
    return {
      ok: false,
      reason:
        "Kişisel gizliliğin için telefon numarası veya uzun sayısal iletişim bilgisi paylaşılamaz.",
    };
  }

  if (SOCIAL_HANDLE_PATTERN.test(text)) {
    return {
      ok: false,
      reason:
        "Kişisel gizliliğin için sosyal medya kullanıcı adı veya iletişim bilgisi paylaşılamaz.",
    };
  }

  return { ok: true };
}

export function generateNicknameAndAvatar(existingNicknames: Set<string>): {
  nickname: string;
  avatarId: AvatarId;
  avatarColor: string;
} {
  for (let attempt = 0; attempt < 60; attempt++) {
    const adj =
      NICKNAME_ADJECTIVES[crypto.randomInt(0, NICKNAME_ADJECTIVES.length)];
    const animal =
      NICKNAME_ANIMALS[crypto.randomInt(0, NICKNAME_ANIMALS.length)];
    const num = crypto.randomInt(10, 100);
    const nickname = `${adj} ${animal.label} ${num}`;
    if (!existingNicknames.has(nickname)) {
      const avatarColor =
        AVATAR_COLORS[crypto.randomInt(0, AVATAR_COLORS.length)];
      return {
        nickname,
        avatarId: animal.avatarId,
        avatarColor,
      };
    }
  }

  // Fallback with 3 digits if a room has huge churn
  const adj = NICKNAME_ADJECTIVES[crypto.randomInt(0, NICKNAME_ADJECTIVES.length)];
  const animal = NICKNAME_ANIMALS[crypto.randomInt(0, NICKNAME_ANIMALS.length)];
  const num = crypto.randomInt(100, 1000);
  return {
    nickname: `${adj} ${animal.label} ${num}`,
    avatarId: animal.avatarId,
    avatarColor: AVATAR_COLORS[crypto.randomInt(0, AVATAR_COLORS.length)],
  };
}

export function safeTokenEqual(a: string | undefined, b: string | undefined): boolean {
  if (!a || !b || typeof a !== "string" || typeof b !== "string") {
    return false;
  }
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Lightweight in-memory sliding-window rate limiter with periodic cleanup.
 */
export class RateLimiter {
  private buckets = new Map<string, number[]>();

  check(key: string, maxRequests: number, windowMs: number): boolean {
    const now = Date.now();
    const cutoff = now - windowMs;
    const timestamps = (this.buckets.get(key) ?? []).filter((t) => t > cutoff);

    if (timestamps.length >= maxRequests) {
      this.buckets.set(key, timestamps);
      return false;
    }

    timestamps.push(now);
    this.buckets.set(key, timestamps);
    return true;
  }

  sweep(maxAgeMs = 5 * 60 * 1000): void {
    const cutoff = Date.now() - maxAgeMs;
    for (const [key, timestamps] of this.buckets.entries()) {
      const recent = timestamps.filter((t) => t > cutoff);
      if (recent.length === 0) {
        this.buckets.delete(key);
      } else {
        this.buckets.set(key, recent);
      }
    }
  }
}
