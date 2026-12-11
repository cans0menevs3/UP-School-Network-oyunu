import test from "node:test";
import assert from "node:assert/strict";
import {
  RateLimiter,
  generateNicknameAndAvatar,
  safeTokenEqual,
  sanitizeText,
  validateContentPrivacy,
} from "../server/moderation.ts";

test("sanitizeText strips angle brackets, control chars, and collapses spaces", () => {
  assert.equal(sanitizeText("  Merhaba   <b>dünya</b>!\n\t "), "Merhaba bdünya/b!");
  assert.equal(sanitizeText("Normal\u200B metin"), "Normal metin");
});

test("validateContentPrivacy allows warm Turkish answers and blocks links/PII", () => {
  assert.equal(
    validateContentPrivacy("Işınlanabilmek isterdim! Sabah deniz kenarında kahve ☕").ok,
    true
  );
  assert.equal(
    validateContentPrivacy("Hidden Figures filmini herkese öneririm 💙").ok,
    true
  );

  // Links
  assert.equal(validateContentPrivacy("Bana https://example.com üzerinden ulaş").ok, false);
  assert.equal(validateContentPrivacy("Site: www.upschool.io").ok, false);
  assert.equal(validateContentPrivacy("Profilim linkedin.com/in/test").ok, false);

  // Emails
  assert.equal(validateContentPrivacy("Mailim ayse.yilmaz@gmail.com").ok, false);

  // Phone numbers
  assert.equal(validateContentPrivacy("Numaram 0532 123 45 67").ok, false);
  assert.equal(validateContentPrivacy("Beni +90 555-987-65-43 ara").ok, false);

  // Social handles
  assert.equal(validateContentPrivacy("Beni ekleyin @ayse_dev").ok, false);
  assert.equal(validateContentPrivacy("instagram: aysedev").ok, false);
});

test("generateNicknameAndAvatar creates unique Turkish nicknames", () => {
  const used = new Set<string>();
  for (let i = 0; i < 40; i++) {
    const res = generateNicknameAndAvatar(used);
    assert.ok(!used.has(res.nickname));
    used.add(res.nickname);
    assert.ok(res.avatarId.length > 0);
    assert.ok(res.avatarColor.startsWith("#"));
  }
});

test("RateLimiter blocks above threshold and allows distinct keys", () => {
  const rl = new RateLimiter();
  assert.equal(rl.check("user1", 2, 1000), true);
  assert.equal(rl.check("user1", 2, 1000), true);
  assert.equal(rl.check("user1", 2, 1000), false);
  assert.equal(rl.check("user2", 2, 1000), true);
});

test("safeTokenEqual matches only identical strings", () => {
  assert.equal(safeTokenEqual("secret123", "secret123"), true);
  assert.equal(safeTokenEqual("secret123", "secret124"), false);
  assert.equal(safeTokenEqual("short", "longer"), false);
  assert.equal(safeTokenEqual(undefined, "abc"), false);
});
