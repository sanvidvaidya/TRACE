/** Everything TRACE knows about a language: its names, how it says "not", its number words and the headings of the page. */
export interface Language {
  name: string;
  own: string;
  /** Words that carry a "not". */
  not: RegExp;
  /** Two to ten. `|` separates forms of the same number. */
  counts: string[];
  /** Headings: what to do, good to know, check this, left out. */
  say: [string, string, string, string];
  rtl?: true;
  /** Written without spaces between words. */
  joined?: true;
}

/** Hindi letters can be written with or without a dot below, and an apostrophe can be straight or curly. */
export const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/\u093c/g, '').normalize('NFC').replace(/[’ʼ]/g, "'");

/** Whole words. A star stands for any letters. */
const words = (list: string) => new RegExp(`(?<![\\p{L}\\p{M}])(?:${fold(list).split(' ').map((w) => w.replaceAll('*', "[\\p{L}\\p{M}']*")).join('|')})(?![\\p{L}\\p{M}])`, 'u');
/** Any part of a word, for languages that put "not" inside the verb. */
const parts = (list: string) => new RegExp(fold(list).split(' ').join('|'), 'u');

const add = (name: string, own: string, not: RegExp, counts: string, say: Language['say'], more: Pick<Language, 'rtl' | 'joined'> = {}): Language =>
  ({ name, own, not, counts: fold(counts).split(' '), say, ...more });

export const LANGUAGES: Record<string, Language> = {
  en: add('English', 'English', words("not no never none nothing cannot without avoid stop unable forbidden *n't"), 'two three four five six seven eight nine ten',
    ['What you need to do', 'Good to know', 'Check this', 'Left out by the AI']),
  ar: add('Arabic', 'العربية', words('لا ولا فلا ألا لن ولن لم ولم ليس* دون بدون غير ممنوع* تجنب* عدم وعدم يمنع يُمنع'), 'اثنان|اثنين|يومين|شهرين|أسبوعين|ساعتين ثلاثة|ثلاث أربعة|أربع خمسة|خمس ستة|ست سبعة|سبع ثمانية|ثماني تسعة|تسع عشرة|عشر',
    ['ما عليك فعله', 'من المفيد أن تعرف', 'تحقق من هذا', 'ما تركه الذكاء الاصطناعي'], { rtl: true }),
  bn: add('Bengali', 'বাংলা', words('না নেই নয় নন ছাড়া বিনা নিষেধ* নিষিদ্ধ*'), 'দুই|দুটি|দু তিন|তিনটি চার|চারটি পাঁচ|পাঁচটি ছয়|ছয়টি সাত|সাতটি আট|আটটি নয়টি দশ|দশটি',
    ['আপনাকে যা করতে হবে', 'জেনে রাখা ভালো', 'এটি যাচাই করুন', 'এআই যা বাদ দিয়েছে']),
  zh: add('Chinese (Simplified)', '简体中文', parts('不 没 勿 别 无 禁 未 免'), '二|两 三 四 五 六 七 八 九 十',
    ['你需要做什么', '你需要知道', '请核对', 'AI 漏掉的内容'], { joined: true }),
  nl: add('Dutch', 'Nederlands', words('niet geen nooit niets niemand zonder verboden vermijd*'), 'twee drie vier vijf zes zeven acht negen tien',
    ['Wat u moet doen', 'Goed om te weten', 'Controleer dit', 'Weggelaten door de AI']),
  fil: add('Filipino', 'Filipino', words("hindi huwag wala walang bawal iwasan ipinagbabawal di 'di"), 'dalawa|dalawang tatlo|tatlong apat lima|limang anim pito|pitong walo|walong siyam sampu|sampung',
    ['Ang kailangan mong gawin', 'Mabuting malaman', 'Suriin ito', 'Hindi isinama ng AI']),
  fr: add('French', 'Français', words("ne n'* pas jamais rien aucun* sans évite* interdit*"), 'deux trois quatre cinq six sept huit neuf dix',
    ['Ce que vous devez faire', 'Bon à savoir', 'À vérifier', "Oublié par l'IA"]),
  de: add('German', 'Deutsch', words('nicht kein* nie niemals nichts ohne verboten vermeide*'), 'zwei drei vier fünf sechs sieben acht neun zehn',
    ['Was Sie tun müssen', 'Gut zu wissen', 'Bitte prüfen', 'Von der KI ausgelassen']),
  gu: add('Gujarati', 'ગુજરાતી', words('નહીં નહિ નહી નથી ના ન નહિં વગર વિના મનાઈ પ્રતિબંધ*'), 'બે ત્રણ ચાર પાંચ છ સાત આઠ નવ દસ',
    ['તમારે શું કરવાનું છે', 'જાણવા જેવું', 'આ ચકાસો', 'AI એ છોડી દીધેલું']),
  hi: add('Hindi', 'हिन्दी', words('नहीं न ना मत बिना मना वर्जित'), 'दो तीन चार पांच|पाँच छह|छः|छ सात आठ नौ दस',
    ['आपको क्या करना है', 'जानने योग्य बातें', 'इसे जाँचें', 'एआई ने जो छोड़ दिया']),
  id: add('Indonesian', 'Bahasa Indonesia', words('tidak jangan bukan tanpa dilarang belum hindari tak'), 'dua tiga empat lima enam tujuh delapan sembilan sepuluh',
    ['Yang harus Anda lakukan', 'Perlu diketahui', 'Periksa ini', 'Dilewatkan oleh AI']),
  it: add('Italian', 'Italiano', words('non mai niente nessun* senza evit* vietat*'), 'due tre quattro cinque sei sette otto nove dieci',
    ['Cosa deve fare', 'Buono a sapersi', 'Da controllare', "Tralasciato dall'IA"]),
  ja: add('Japanese', '日本語', parts('ない ません なく ずに 禁 無 不 避け'), '二 三 四 五 六 七 八 九 十',
    ['あなたがすること', '知っておくこと', '確認してください', 'AIが省いた文'], { joined: true }),
  ko: add('Korean', '한국어', parts('안\\s 못 없 않 마세요 마십 말고 마라 금지 불가 아니 아닌'), '두|둘|이틀 세|셋|사흘 네|넷 다섯 여섯 일곱|일주일 여덟 아홉 열|열흘',
    ['해야 할 일', '알아 두세요', '확인하세요', 'AI가 빠뜨린 문장']),
  mr: add('Marathi', 'मराठी', words('नका नको नाही नाहीत नये नयेत न ना शिवाय विना बिना मनाई नस*'), 'दोन तीन चार पाच सहा सात आठ नऊ दहा',
    ['तुम्हाला काय करायचे आहे', 'माहीत असू द्या', 'हे तपासा', 'एआयने वगळलेले']),
  pl: add('Polish', 'Polski', words('nie bez nigdy nic ani zakaz* zabron* żad* unikaj* niemożliw*'), 'dwa|dwie|dwóch|dwoma trzy|trzech cztery|czterech pięć|pięciu sześć|sześciu siedem|siedmiu osiem|ośmiu dziewięć|dziewięciu dziesięć|dziesięciu',
    ['Co musisz zrobić', 'Warto wiedzieć', 'Sprawdź to', 'Pominięte przez AI']),
  pt: add('Portuguese', 'Português', words('não nunca nada nenhum* sem nem evit* proibid*'), 'dois|duas três quatro cinco seis sete oito nove dez',
    ['O que você precisa fazer', 'Bom saber', 'Confira isto', 'Deixado de fora pela IA']),
  pa: add('Punjabi', 'ਪੰਜਾਬੀ', words('ਨਹੀਂ ਨਹੀ ਨਾ ਨਾਂ ਬਿਨਾਂ ਬਿਨਾ ਮਨਾਹੀ ਮਨ੍ਹਾ'), 'ਦੋ ਤਿੰਨ ਚਾਰ ਪੰਜ ਛੇ ਸੱਤ ਅੱਠ ਨੌਂ|ਨੌ ਦਸ',
    ['ਤੁਹਾਨੂੰ ਕੀ ਕਰਨਾ ਹੈ', 'ਜਾਣਨ ਯੋਗ', 'ਇਸ ਦੀ ਜਾਂਚ ਕਰੋ', 'AI ਨੇ ਜੋ ਛੱਡ ਦਿੱਤਾ']),
  ru: add('Russian', 'Русский', words('не ни нет нельзя без запрещ* никогда ничего невозможно избега*'), 'два|две|двух|двумя три|трёх|трех четыре|четырёх|четырех пять|пяти шесть|шести семь|семи восемь|восьми девять|девяти десять|десяти',
    ['Что нужно сделать', 'Полезно знать', 'Проверьте это', 'Пропущено ИИ']),
  es: add('Spanish', 'Español', words('no nunca nada ning* sin ni evit* prohibid*'), 'dos tres cuatro cinco seis siete ocho nueve diez',
    ['Lo que tiene que hacer', 'Bueno saberlo', 'Compruebe esto', 'Lo que la IA dejó fuera']),
  sw: add('Swahili', 'Kiswahili', words('si bila kamwe hakuna hapana marufuku usi* msi* asi* wasi* isi* hu* ha* epuka'), 'mbili|miwili|wawili tatu|mitatu nne|minne tano|mitano sita saba nane|minane tisa kumi',
    ['Unachohitaji kufanya', 'Vizuri kujua', 'Hakikisha hili', 'Yaliyoachwa na AI']),
  ta: add('Tamil', 'தமிழ்', parts('கூடாது வேண்டாம் இல்லை இல்லா ாமல் ாது ாதீர் தவிர்'), 'இரண்டு|இரு மூன்று நான்கு ஐந்து ஆறு ஏழு எட்டு ஒன்பது பத்து',
    ['நீங்கள் செய்ய வேண்டியவை', 'தெரிந்து கொள்ளுங்கள்', 'இதைச் சரிபாருங்கள்', 'AI விட்டுவிட்டவை']),
  te: add('Telugu', 'తెలుగు', parts('వద్దు కాదు లేదు కూడదు కుండా లేరు రాదు లేని ద్దు కండి ించరు ించదు ించవు'), 'రెండు మూడు నాలుగు ఐదు ఆరు ఏడు ఎనిమిది తొమ్మిది పది',
    ['మీరు చేయవలసినవి', 'తెలుసుకోవలసినవి', 'దీన్ని సరిచూడండి', 'AI వదిలేసినవి']),
  th: add('Thai', 'ไทย', parts('ไม่ ห้าม อย่า งด ปราศจาก'), 'สอง สาม สี่ ห้า หก เจ็ด แปด เก้า สิบ',
    ['สิ่งที่คุณต้องทำ', 'ควรรู้', 'ตรวจสอบข้อนี้', 'สิ่งที่ AI ข้ามไป'], { joined: true }),
  tr: add('Turkish', 'Türkçe', parts('değil yok asla hiç yasak mayın meyin maz mez madan meden mıyor miyor muyor müyor mayacak meyecek mayan meyen'), 'iki üç dört beş altı yedi sekiz dokuz on',
    ['Yapmanız gerekenler', 'Bilmeniz iyi olur', 'Bunu kontrol edin', 'Yapay zekânın atladıkları']),
  uk: add('Ukrainian', 'Українська', words("не ні немає без заборон* ніколи нічого жодн* уник* неможливо"), "два|дві|двох три|трьох чотири|чотирьох п'ять|п'яти шість|шести сім|семи вісім|восьми дев'ять|дев'яти десять|десяти",
    ['Що потрібно зробити', 'Корисно знати', 'Перевірте це', 'Пропущено ШІ']),
  ur: add('Urdu', 'اردو', words('نہیں نہ مت بغیر بنا منع ممنوع'), 'دو تین چار پانچ چھ سات آٹھ نو دس',
    ['آپ کو کیا کرنا ہے', 'جاننا اچھا ہے', 'اسے جانچ لیں', 'اے آئی نے جو چھوڑ دیا'], { rtl: true }),
  vi: add('Vietnamese', 'Tiếng Việt', words('không đừng chưa cấm tránh chẳng chớ'), 'hai ba bốn|tư năm sáu bảy tám chín mười',
    ['Việc bạn cần làm', 'Nên biết', 'Hãy kiểm tra', 'AI đã bỏ sót']),
};

/** Numbers from two to ten written as words. */
export function countsIn(text: string, lang: string): string[] {
  const { counts, joined } = LANGUAGES[lang];
  const said = fold(text);
  // Arabic writes "by", "and", "for" and "the" onto the next word.
  const list = new Set(said.split(/[^\p{L}\p{M}']+/u).flatMap((w) => (lang === 'ar' ? [w, w.replace(/^[وف]?[بلك]?(?:ال)?/, '')] : [w])));
  return counts.flatMap((ways, i) => (ways.split('|').some((w) => (joined ? said.includes(w) : list.has(w))) ? [String(i + 2)] : []));
}

/** English first, then the rest by the name their own readers look for. */
export const LANGUAGE_LIST = Object.entries(LANGUAGES);
export const isLanguage = (v: unknown): v is string => typeof v === 'string' && Object.hasOwn(LANGUAGES, v);
