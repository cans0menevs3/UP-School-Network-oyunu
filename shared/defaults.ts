import type { AvatarId, PhaseDurations, QuestionItem, ReactionType } from "./types.ts";

export const APP_NAME = "Let's Connect!";
export const APP_TAGLINE = "Discover. Connect. Grow Together.";
export const EVENT_TITLE = "UP School • Birbirini Geliştiren Kadınlar 2027";

export const MAX_ANSWER_LENGTH = 150;
export const MAX_COMMENT_LENGTH = 150;
export const MAX_QUESTION_LENGTH = 180;
export const DEFAULT_ACTIVE_QUESTION_COUNT = 5;

export const PRIVACY_REMINDER_TEXT =
  "Lütfen cevap ve yorumlarında kişisel bilgilerini veya iletişim bilgilerini paylaşma.";

export const ANSWER_SUBMITTED_MESSAGE =
  "Cevabın alındı! Diğer cevapları keşfetmeye hazır ol.";

export const CELEBRATION_TITLE =
  "Birlikte keşfettik, öğrendik ve yeni ortak noktalar bulduk! 💙";

export const CELEBRATION_SUBTITLE =
  "Bu sadece başlangıç. Community Builder'ınızın yönlendirmesiyle sohbetinizi mevcut topluluğumuzda sürdürebilirsiniz.";

export const DEFAULT_PHASE_DURATIONS: PhaseDurations = {
  answeringSec: 60,
  discoverSec: 90,
  shareSec: 60,
};

export const REACTION_META: Array<{
  type: ReactionType;
  emoji: string;
  label: string;
}> = [
  { type: "heart", emoji: "💙", label: "Harika" },
  { type: "sparkle", emoji: "✨", label: "İlham Verici" },
  { type: "clap", emoji: "🙌", label: "Ben de!" },
  { type: "bulb", emoji: "💡", label: "Güzel Fikir" },
  { type: "smile", emoji: "😊", label: "Gülümsetti" },
];

export const DEFAULT_QUESTIONS: QuestionItem[] = [
  {
    id: "q-1",
    text: "Bir süper gücün olsaydı ne olmasını isterdin?",
    enabled: true,
  },
  {
    id: "q-2",
    text: "Seni en çok mutlu eden aktivite nedir?",
    enabled: true,
  },
  {
    id: "q-3",
    text: "Herkese önerebileceğin bir film, kitap veya dizi ne olurdu?",
    enabled: true,
  },
  {
    id: "q-4",
    text: "Bir günlüğüne istediğin herhangi bir mesleği deneyimleyebilseydin hangisini seçerdin?",
    enabled: true,
  },
  {
    id: "q-5",
    text: "Teknolojiyle çözmek istediğin bir problem ne olurdu?",
    enabled: true,
  },
  {
    id: "q-6",
    text: "Bir girişim ekibinde hangi yeteneğinle katkı sağlamak isterdin?",
    enabled: false,
  },
  {
    id: "q-7",
    text: "Bu toplulukta hangi beceriyi geliştirmek istiyorsun?",
    enabled: false,
  },
  {
    id: "q-8",
    text: "Birlikte öğrenebileceğimiz bir konu öner!",
    enabled: false,
  },
  {
    id: "q-9",
    text: "Hayatının şu anki bölümüne bir film adı verseydin ne olurdu?",
    enabled: false,
  },
  {
    id: "q-10",
    text: "Birbirimize verebileceğimiz en güzel motivasyon tavsiyesi ne olurdu?",
    enabled: false,
  },
];

export const NICKNAME_ADJECTIVES: string[] = [
  "Mavi",
  "Meraklı",
  "Neşeli",
  "Cesur",
  "Yaratıcı",
  "Enerjik",
  "Parlak",
  "Güneşli",
  "İlhamlı",
  "Sakin",
  "Özgür",
  "Umutlu",
  "Bilge",
  "Kıvrak",
  "Samimi",
  "Hızlı",
  "Renkli",
  "Pozitif",
];

export const NICKNAME_ANIMALS: Array<{ label: string; avatarId: AvatarId }> = [
  { label: "Panda", avatarId: "panda" },
  { label: "Tilki", avatarId: "fox" },
  { label: "Baykuş", avatarId: "owl" },
  { label: "Su Samuru", avatarId: "otter" },
  { label: "Koala", avatarId: "koala" },
  { label: "Kedi", avatarId: "cat" },
  { label: "Yunus", avatarId: "dolphin" },
  { label: "Kelebek", avatarId: "butterfly" },
  { label: "Kirpi", avatarId: "hedgehog" },
  { label: "Kuğu", avatarId: "swan" },
  { label: "Tavşan", avatarId: "rabbit" },
  { label: "Arı", avatarId: "bee" },
];

export const AVATAR_COLORS: string[] = [
  "#0B4CF5", // UP School Royal Blue
  "#0284C7", // Sky Blue
  "#2563EB", // Cobalt
  "#0891B2", // Cyan Teal
  "#4F46E5", // Indigo
  "#0D9488", // Emerald Teal
  "#7C3AED", // Soft Violet
  "#1D4ED8", // Deep Azure
];
