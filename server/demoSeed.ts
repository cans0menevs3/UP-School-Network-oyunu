import type { AvatarId, ReactionType } from "../shared/types.ts";

export interface DemoPersona {
  nickname: string;
  avatarId: AvatarId;
  avatarColor: string;
}

export interface DemoSampleAnswer {
  personaIndex: number;
  text: string;
  reactions: Partial<Record<ReactionType, number>>;
  comments: Array<{ personaIndex: number; text: string }>;
}

/**
 * Clearly fictional, non-identifying sample participants and answers
 * used ONLY when the user explicitly enters Demo Mode.
 */
export const DEMO_PERSONAS: DemoPersona[] = [
  { nickname: "Mavi Panda 24", avatarId: "panda", avatarColor: "#0B4CF5" },
  { nickname: "Meraklı Tilki 12", avatarId: "fox", avatarColor: "#0284C7" },
  { nickname: "Güneşli Baykuş 41", avatarId: "owl", avatarColor: "#4F46E5" },
  { nickname: "Neşeli Yunus 18", avatarId: "dolphin", avatarColor: "#0891B2" },
  { nickname: "Yaratıcı Kedi 35", avatarId: "cat", avatarColor: "#0D9488" },
  { nickname: "Cesur Koala 67", avatarId: "koala", avatarColor: "#7C3AED" },
];

export const DEMO_ANSWERS_BY_QUESTION_ID: Record<string, DemoSampleAnswer[]> = {
  "q-1": [
    {
      personaIndex: 0,
      text: "Dünyadaki tüm dilleri ve yazılım dillerini anında anlayıp konuşabilmek isterdim!",
      reactions: { heart: 4, sparkle: 3, clap: 2 },
      comments: [
        { personaIndex: 1, text: "Aynı şeyi düşündüm! Hem seyahat hem kodlama için şahane olurdu." },
        { personaIndex: 3, text: "Özellikle eski dokümantasyonları tek bakışta çözmek harika olurdu 😄" },
      ],
    },
    {
      personaIndex: 1,
      text: "Işınlanabilmek! Sabah deniz kenarında kahve içip öğlen bambaşka bir şehirde toplantıya yetişirdim.",
      reactions: { heart: 3, smile: 4, clap: 3 },
      comments: [
        { personaIndex: 4, text: "Trafikte geçen tüm zamanı geri kazanmak büyük lüks!" },
      ],
    },
    {
      personaIndex: 2,
      text: "Zamanı kısa süreliğine durdurup kitap okumak ve biraz nefes almak isterdim.",
      reactions: { heart: 5, sparkle: 2 },
      comments: [
        { personaIndex: 5, text: "Sınav ve proje haftalarında kesinlikle en çok işe yarayacak güç ✨" },
      ],
    },
    {
      personaIndex: 3,
      text: "İnsanların motivasyonunu tek bir sohbetle yükseltebilme gücü!",
      reactions: { heart: 4, bulb: 2, sparkle: 4 },
      comments: [],
    },
  ],
  "q-2": [
    {
      personaIndex: 4,
      text: "Kulaklığımı takıp yeni müzikler keşfederek uzun yürüyüşlere çıkmak beni inanılmaz yeniliyor.",
      reactions: { heart: 3, clap: 4 },
      comments: [
        { personaIndex: 0, text: "Özellikle akşamüstü yürüyüşleri + güzel bir çalma listesi favorim!" },
      ],
    },
    {
      personaIndex: 5,
      text: "Arkadaşlarımla masa oyunu oynamak ve yeni kahve tarifleri denemek.",
      reactions: { smile: 3, heart: 2, clap: 2 },
      comments: [
        { personaIndex: 2, text: "En sevdiğin masa oyunu hangisi? Ben Catan ve Dixit çok seviyorum!" },
      ],
    },
    {
      personaIndex: 0,
      text: "Sıfırdan küçük bir tasarım ya da web projesi yapıp ilk kez çalıştığını görmek!",
      reactions: { sparkle: 5, bulb: 3, heart: 4 },
      comments: [],
    },
  ],
  "q-3": [
    {
      personaIndex: 2,
      text: "Hidden Figures filmi — teknoloji ve dayanışma konusunda her izlediğimde ilham veriyor.",
      reactions: { heart: 5, sparkle: 4, clap: 3 },
      comments: [
        { personaIndex: 3, text: "Kesinlikle! Müziği ve hikâyesi muhteşem." },
      ],
    },
    {
      personaIndex: 1,
      text: "Atomik Alışkanlıklar kitabı: küçük adımların zamanla nasıl büyük fark yarattığını çok güzel anlatıyor.",
      reactions: { bulb: 4, clap: 3 },
      comments: [],
    },
    {
      personaIndex: 5,
      text: "Studio Ghibli filmleri, özellikle Ruhların Kaçışı — ne zaman izlesem hayal gücümü tazeliyor.",
      reactions: { heart: 4, smile: 3 },
      comments: [
        { personaIndex: 4, text: "Howl's Moving Castle da benim favorim 💙" },
      ],
    },
  ],
  "q-4": [
    {
      personaIndex: 3,
      text: "Bir günlüğüne astronot olup dünyayı uzaydan izlemek isterdim.",
      reactions: { sparkle: 5, heart: 3 },
      comments: [],
    },
    {
      personaIndex: 4,
      text: "Bir animasyon stüdyosunda sanat yönetmeni olarak karakter dünyaları tasarlamak!",
      reactions: { heart: 4, bulb: 3 },
      comments: [
        { personaIndex: 0, text: "Pixar mutfağını görmek inanılmaz eğlenceli olurdu!" },
      ],
    },
    {
      personaIndex: 0,
      text: "Deniz biyoloğu olup mercan resiflerini araştırmak çok heyecan verici olurdu.",
      reactions: { sparkle: 3, clap: 2 },
      comments: [],
    },
  ],
  "q-5": [
    {
      personaIndex: 1,
      text: "Eğitim kaynaklarına erişimi herkes için daha kolay ve kişiselleştirilmiş hale getirmek.",
      reactions: { heart: 5, bulb: 4, sparkle: 3 },
      comments: [
        { personaIndex: 2, text: "Erişilebilirlik odaklı bir ürün fikri üzerine konuşmayı çok isterim!" },
      ],
    },
    {
      personaIndex: 5,
      text: "Gıda israfını azaltan mahalle bazlı akıllı paylaşım ve planlama sistemleri geliştirmek.",
      reactions: { bulb: 5, clap: 3 },
      comments: [],
    },
    {
      personaIndex: 2,
      text: "Görme ve işitme engelli kullanıcılar için günlük web deneyimini iyileştiren araçlar üretmek.",
      reactions: { heart: 6, sparkle: 4 },
      comments: [
        { personaIndex: 4, text: "Harika bir amaç! UI erişilebilirliği öğrenmek benim de hedefim." },
      ],
    },
  ],
};

export const DEMO_FALLBACK_ANSWERS: DemoSampleAnswer[] = [
  {
    personaIndex: 0,
    text: "Birlikte öğrenip birbirimize cesaret vereceğimiz harika bir dönem olsun!",
    reactions: { heart: 3, sparkle: 2 },
    comments: [],
  },
  {
    personaIndex: 2,
    text: "Farklı bakış açıları dinlemek ve yeni proje fikirleri üretmek için çok heyecanlıyım.",
    reactions: { clap: 3, bulb: 2 },
    comments: [],
  },
  {
    personaIndex: 4,
    text: "Yeni araçlar denerken hatalardan korkmadan paylaşabilmek en büyük güç bence.",
    reactions: { heart: 4, smile: 2 },
    comments: [],
  },
];
