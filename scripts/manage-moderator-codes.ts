import { ModeratorAuthService } from "../server/moderatorAuth.ts";

/**
 * Program ekibi için moderatör erişim kodu yönetim aracı.
 *
 * Kullanım:
 *   npm run mod:list
 *   npm run mod:add "Ekip Üyesi Adı veya Etiketi"
 *   npm run mod:revoke <kod-id>
 */
const auth = new ModeratorAuthService({ autoBootstrapPilotCodes: false });
const [cmd, arg1, arg2] = process.argv.slice(2);

if (cmd === "list") {
  const list = auth.listSafeMetadata();
  if (list.length === 0) {
    console.log("Henüz tanımlı moderatör erişim kodu yok. `npm run mod:add \"Etiket\"` ile ekleyebilirsiniz.");
  } else {
    console.table(
      list.map((item) => ({
        ID: item.id,
        Etiket: item.label,
        Durum: item.active ? "AKTİF" : "İPTAL EDİLDİ",
        Oluşturma: item.createdAt.slice(0, 16).replace("T", " "),
      }))
    );
  }
} else if (cmd === "add") {
  const label = arg1 || `Moderatör ${Date.now().toString().slice(-4)}`;
  const { record, plainCode } = auth.addCode(label, arg2);
  console.log("\nYeni moderatör erişim kodu oluşturuldu:");
  console.log(`  ID     : ${record.id}`);
  console.log(`  Etiket : ${record.label}`);
  console.log(`  Kod    : ${plainCode}`);
  console.log("\nNot: Bu kod sunucuda yalnızca hash olarak saklanır. İlgili moderatöre güvenli kanaldan iletin.\n");
} else if (cmd === "revoke") {
  if (!arg1) {
    console.error("Hata: İptal edilecek kodun ID'sini belirtin. Örn: npm run mod:revoke mod-a1b2c3d4");
    process.exit(1);
  }
  const ok = auth.revokeById(arg1);
  if (!ok) {
    console.error(`Hata: "${arg1}" ID'li kayıt bulunamadı.`);
    process.exit(1);
  }
  console.log(`"${arg1}" ID'li moderatör erişim kodu iptal edildi. Değişiklik anında geçerlidir.`);
} else {
  console.log("Kullanım:");
  console.log('  npm run mod:list                 -> Tanımlı moderatör kodlarını (hashsiz meta) listeler');
  console.log('  npm run mod:add "Etiket"         -> Yeni güvenli erişim kodu üretir');
  console.log("  npm run mod:revoke <id>          -> Mevcut kodu anında iptal eder");
}
