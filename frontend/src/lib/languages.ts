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

/** Hindi letters can be written with or without a dot below, Persian with or without an invisible gap, and an apostrophe can be straight or curly. */
export const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u093c\u0a3c\u200c-\u200f]/g, '').normalize('NFC').replace(/[’ʼ]/g, "'");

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
  as: add('Assamese', 'অসমীয়া', words('নাই নহয়* নোৱাৰ* নালাগে নকৰ* নাখা* নাযা* নিদি* নেখা* নলব* নল\'* নথক* নহ* নাপা* নোহোৱা* বিনা অবিহনে নিষেধ* নিষিদ্ধ* বন্ধ'), 'দুই|দুটা|দুবাৰ|দুবাৰতকৈ তিনি|তিনিটা চাৰি|চাৰিটা পাঁচ|পাঁচটা ছয়|ছটা সাত|সাতটা আঠ|আঠটা নটা দহ|দহটা',
    ['আপুনি কৰিবলগীয়া', 'জানি থওক', 'এইটো পৰীক্ষা কৰক', 'AI-এ এৰি যোৱা']),
  bho: add('Bhojpuri', 'भोजपुरी', words('ना नइखे नइखीं नइखन नाहीं नहीं न मत जनि बिना मना'), 'दू|दुई|दो तीन चार पांच|पाँच छह|छव|छः सात आठ नौ दस',
    ['रउआ का करे के बा', 'जाने लायक बात', 'एकरा जाँचीं', 'एआई जवन छोड़ दिहलस']),
  kn: add('Kannada', 'ಕನ್ನಡ', parts('ಬೇಡ ಇಲ್ಲ ಿಲ್ಲ ಬಾರದು ಕೂಡದು ದಿರಿ ದಂತೆ ನಿಷೇಧ ನಿಷಿದ್ಧ ಅಲ್ಲ'), 'ಎರಡು ಮೂರು ನಾಲ್ಕು ಐದು ಆರು ಏಳು ಎಂಟು ಒಂಬತ್ತು ಹತ್ತು',
    ['ನೀವು ಏನು ಮಾಡಬೇಕು', 'ತಿಳಿದಿರಲಿ', 'ಇದನ್ನು ಪರಿಶೀಲಿಸಿ', 'AI ಬಿಟ್ಟದ್ದು']),
  mai: add('Maithili', 'मैथिली', words('नहि नहिं नै नञि नहीं न ना मत जुनि बिना मना'), 'दू|दुइ|दो तीन चारि|चार पांच|पाँच छह|छः|छ सात आठ नौ दस',
    ['अहाँ केँ की करबाक अछि', 'जानब नीक', 'एकरा जाँचू', 'एआई जे छोड़ि देलक']),
  ml: add('Malayalam', 'മലയാളം', parts('രുത് ഇല്ല ില്ല വേണ്ട ാതെ അല്ല ഒഴിവാക്ക'), 'രണ്ട് മൂന്ന് നാല് അഞ്ച് ആറ് ഏഴ് എട്ട് ഒമ്പത്|ഒൻപത് പത്ത്',
    ['നിങ്ങൾ ചെയ്യേണ്ടത്', 'അറിഞ്ഞിരിക്കുക', 'ഇത് പരിശോധിക്കുക', 'AI വിട്ടുപോയത്']),
  ne: add('Nepali', 'नेपाली', words('होइन *दैन *दैनन् *छैन *छैनन् *दिन *दिनँ *दैनौँ नगर* नखा* नजा* नलि* नदि* नरोक* नहु* नछो* नआ* नपर* बिना मनाही निषेध*'), 'दुई|दुइ तीन चार पाँच|पांच छ|छः सात आठ नौ दस',
    ['तपाईंले गर्नुपर्ने कुरा', 'थाहा पाउनु राम्रो', 'यो जाँच्नुहोस्', 'एआईले छोडेको']),
  or: add('Odia', 'ଓଡ଼ିଆ', words('*ନାହିଁ *ନାହାନ୍ତି ନୁହେଁ ନ ନା ବିନା ମନା ନିଷେଧ* ନିଷିଦ୍ଧ*'), 'ଦୁଇ|ଦୁଇଟି|ଦୁଇଥର|ଦୁଇଥରରୁ ତିନି|ତିନୋଟି ଚାରି|ଚାରୋଟି ପାଞ୍ଚ|ପାଞ୍ଚଟି ଛଅ ସାତ ଆଠ ନଅ ଦଶ',
    ['ଆପଣଙ୍କୁ କଣ କରିବାକୁ ପଡ଼ିବ', 'ଜାଣି ରଖନ୍ତୁ', 'ଏହା ଯାଞ୍ଚ କରନ୍ତୁ', 'AI ଛାଡ଼ି ଦେଇଥିବା କଥା']),
  sd: add('Sindhi', 'سنڌي', words('نه نٿو نٿا نٿي ناهي ناهن بغير منع'), 'ٻه|ٻن ٽي|ٽن چار|چئن پنج|پنجن ڇهه|ڇهن ست|ستن اٺ|اٺن نو ڏهه|ڏهن',
    ['توهان کي ڇا ڪرڻو آهي', 'ڄاڻڻ سٺو آهي', 'هن کي جانچيو', 'AI جيڪو ڇڏي ڏنو'], { rtl: true }),
  si: add('Sinhala', 'සිංහල', parts('නැත නැහැ එපා නො තොරව තහනම් නැති නැතුව බැහැ'), 'දෙක|දෙකක්|දෙවරක් තුන|තුනක්|තුන් හතර|හතරක් පහ|පහක් හය|හයක් හත|හතක් අට|අටක් නවය|නවයක් දහය|දහයක්',
    ['ඔබ කළ යුතු දේ', 'දැනගැනීම හොඳයි', 'මෙය පරීක්ෂා කරන්න', 'AI අතහැර දැමූ දේ']),
  af: add('Afrikaans', 'Afrikaans', words('nie geen nooit sonder niks verbode* vermy* moenie'), 'twee drie vier vyf ses sewe agt nege tien',
    ['Wat u moet doen', 'Goed om te weet', 'Kontroleer dit', 'Weggelaat deur die KI']),
  am: add('Amharic', 'አማርኛ', parts('አይ አት አል ያለ ክልክል የለ'), 'ሁለት ሦስት|ሶስት አራት አምስት ስድስት ሰባት ስምንት ዘጠኝ አስር|ዐሥር',
    ['ማድረግ ያለብዎት', 'ማወቅ ጥሩ ነው', 'ይህን ያረጋግጡ', 'AI ያስቀረው']),
  hy: add('Armenian', 'Հայերեն', words('չ* մի ոչ առանց երբեք արգել*'), 'երկու երեք չորս հինգ վեց յոթ ութ ինը|իննը տասը|տաս',
    ['Ինչ պետք է անեք', 'Լավ է իմանալ', 'Ստուգեք սա', 'ԱԲ-ի բաց թողածը']),
  bg: add('Bulgarian', 'Български', words('не без никога нищо няма нито забран* избягва* никак*'), 'два|две три четири пет шест седем осем девет десет',
    ['Какво трябва да направите', 'Добре е да знаете', 'Проверете това', 'Пропуснато от ИИ']),
  my: add('Burmese', 'မြန်မာ', parts('ပါနဲ့ ပါနှင့် မရ မလုပ် ဘူး မရှိ မပါ တားမြစ် မဖြစ်'), 'နှစ် သုံး လေး ငါး ခြောက် ခုနစ်|ခုနှစ် ရှစ် ကိုး ဆယ်',
    ['သင်လုပ်ရမည့်အရာ', 'သိထားသင့်သည်', 'ဒါကို စစ်ဆေးပါ', 'AI ချန်ခဲ့သည်များ'], { joined: true }),
  ca: add('Catalan', 'Català', words('no mai res sense cap ni evit* prohibi*'), 'dos|dues tres quatre cinc sis set vuit nou deu',
    ['Què ha de fer', 'És bo saber-ho', 'Comproveu això', 'Omès per la IA']),
  'zh-Hant': add('Chinese (Traditional)', '繁體中文', parts('不 沒 勿 別 無 禁 未 免'), '二|兩 三 四 五 六 七 八 九 十',
    ['你需要做什麼', '你需要知道', '請核對', 'AI 漏掉的內容'], { joined: true }),
  hr: add('Croatian', 'Hrvatski', words('ne ni niti bez nikad* ništa nema nemoj* nije nisu nisam nismo zabranj* izbjegava*'), 'dva|dvije|dvaput tri|triput četiri pet šest sedam osam devet deset',
    ['Što trebate učiniti', 'Dobro je znati', 'Provjerite ovo', 'AI je izostavio']),
  cs: add('Czech', 'Čeština', /(?<!\p{L})(?:ne(?!bo(?!\p{L})|moc|děl|j)\p{L}*|(?:ani|bez|nikdy|nic|žádn\p{L}*|zákaz\p{L}*|zakáz\p{L}*)(?!\p{L}))/u, 'dva|dvě|dvou|dvakrát tři|tří|třikrát čtyři|čtyř pět|pěti šest|šesti sedm|sedmi osm|osmi devět|devíti deset|deseti',
    ['Co musíte udělat', 'Dobré vědět', 'Zkontrolujte to', 'Vynecháno umělou inteligencí']),
  da: add('Danish', 'Dansk', words('ikke ej aldrig uden ingen intet forbudt* undgå*'), 'to tre fire fem seks syv otte ni ti',
    ['Det skal du gøre', 'Godt at vide', 'Tjek dette', 'Udeladt af AI']),
  fi: add('Finnish', 'Suomi', words('ei en emme ette eivät eikä älä älkää äläkä ilman kielletty* vält* koskaan'), 'kaksi|kahden|kahdesti|kahta kolme|kolmen|kolmesti neljä|neljän viisi|viiden kuusi|kuuden seitsemän kahdeksan yhdeksän kymmenen',
    ['Mitä sinun pitää tehdä', 'Hyvä tietää', 'Tarkista tämä', 'Tekoäly jätti pois']),
  ka: add('Georgian', 'ქართული', words('არ არა ნუ ვერ გარეშე აკრძალ* არასოდეს არაფერი'), 'ორი|ორ|ორჯერ სამი|სამ|სამჯერ ოთხი|ოთხ ხუთი|ხუთ ექვსი|ექვს შვიდი|შვიდ რვა ცხრა ათი|ათ',
    ['რა უნდა გააკეთოთ', 'კარგია იცოდეთ', 'შეამოწმეთ ეს', 'რაც AI-მ გამოტოვა']),
  el: add('Greek', 'Ελληνικά', words('δεν δε μη μην όχι ούτε ποτέ χωρίς κανέν* καμία τίποτα απαγορ* αποφ*'), 'δύο|δυο τρεις|τρία|τριών τέσσερις|τέσσερα|τεσσάρων πέντε έξι επτά|εφτά οκτώ|οχτώ εννέα|εννιά δέκα',
    ['Τι πρέπει να κάνετε', 'Καλό είναι να ξέρετε', 'Ελέγξτε αυτό', 'Όσα παρέλειψε η τεχνητή νοημοσύνη']),
  ht: add('Haitian Creole', 'Kreyòl ayisyen', words('pa pap poko san janm anyen okenn entèdi evite'), 'de twa kat senk sis sèt uit|wit nèf dis',
    ['Sa ou dwe fè', 'Bon pou konnen', 'Verifye sa', 'Sa AI a kite deyò']),
  ha: add('Hausa', 'Hausa', words('kada kar ba babu bai ban baya hana* haramta* banda'), 'biyu|biyun uku huɗu|hudu biyar shida bakwai takwas tara goma',
    ['Abin da ya kamata ku yi', 'Yana da kyau a sani', 'Ku duba wannan', 'Abin da AI ya bari']),
  he: add('Hebrew', 'עברית', words('לא ולא שלא אל ואל אין בלי ללא אסור* לעולם אינ* הימנע* להימנע'), 'שתי|שני|שתיים|שניים|פעמיים|יומיים|שבועיים|שעתיים|חודשיים שלוש|שלושה ארבע|ארבעה חמש|חמישה שש|שישה שבע|שבעה שמונה תשע|תשעה עשר|עשרה',
    ['מה עליך לעשות', 'טוב לדעת', 'כדאי לבדוק', 'מה שהבינה המלאכותית השמיטה'], { rtl: true }),
  hu: add('Hungarian', 'Magyar', words('nem ne nincs* sem se soha sose tilos nélkül kerülj* semmi*'), 'két|kettő|kétszer három|háromszor négy|négyszer öt|ötször hat|hatszor hét|hétszer nyolc kilenc tíz',
    ['Amit meg kell tennie', 'Jó tudni', 'Ellenőrizze ezt', 'Amit az AI kihagyott']),
  ga: add('Irish', 'Gaeilge', words('ná ní níl níor nach nár gan riamh cosc* seachain*'), 'dhá|dó|beirt trí|triúr ceithre|ceathair cúig sé seacht ocht naoi deich',
    ['An rud a chaithfidh tú a dhéanamh', 'Eolas úsáideach', 'Seiceáil é seo', 'Fágtha ar lár ag an AI']),
  km: add('Khmer', 'ខ្មែរ', parts('មិន កុំ គ្មាន ហាម ឥត'), 'ពីរ បី បួន ប្រាំ ប្រាំមួយ ប្រាំពីរ ប្រាំបី ប្រាំបួន ដប់',
    ['អ្វីដែលអ្នកត្រូវធ្វើ', 'គួរដឹង', 'សូមពិនិត្យចំណុចនេះ', 'អ្វីដែល AI បានរំលង'], { joined: true }),
  ms: add('Malay', 'Bahasa Melayu', words('tidak jangan bukan tanpa dilarang belum elak* tak usah'), 'dua tiga empat lima enam tujuh lapan sembilan sepuluh',
    ['Apa yang anda perlu buat', 'Baik untuk tahu', 'Semak ini', 'Ditinggalkan oleh AI']),
  nb: add('Norwegian', 'Norsk', words('ikke aldri uten ingen ingenting forbudt* unngå*'), 'to tre fire fem seks sju|syv åtte ni ti',
    ['Dette må du gjøre', 'Greit å vite', 'Sjekk dette', 'Utelatt av KI-en']),
  ps: add('Pashto', 'پښتو', words('نه مه بې پرته منع ممنوع* نش* نده'), 'دوه درې څلور پنځه شپږ اووه|اوه اته نهه لس',
    ['تاسو باید څه وکړئ', 'ښه ده چې پوه شئ', 'دا وګورئ', 'هغه څه چې AI پرېښي'], { rtl: true }),
  fa: add('Persian', 'فارسی', words('نه نباید* نیست* نکن* نکر* ننو* نخو* نمی* نده* ندار* نرو* نشو* نگیر* نیا* نزن* نبر* بدون هرگز هیچ ممنوع* خودداری'), 'دو سه چهار پنج شش هفت هشت نُه ده',
    ['کارهایی که باید انجام دهید', 'خوب است بدانید', 'این را بررسی کنید', 'آنچه هوش مصنوعی جا انداخت'], { rtl: true }),
  ro: add('Romanian', 'Română', words('nu n-* nici niciodată nimic niciun* nicio fără interzis* evit*'), 'doi|două trei patru cinci șase șapte opt nouă zece',
    ['Ce trebuie să faceți', 'Bine de știut', 'Verificați acest lucru', 'Omis de AI']),
  gd: add('Scottish Gaelic', 'Gàidhlig', words('na cha chan nach gun gin toirmisg* seachain*'), 'dà|dhà|dithis trì|triùir ceithir còig sia seachd ochd naoi deich',
    ['Na feumas tu dèanamh', 'Math fios a bhith agad', 'Thoir sùil air seo', 'Air fhàgail às leis an AI']),
  sr: add('Serbian, in Cyrillic letters', 'Српски', words('не ни нити без никад* ништа нема немој* није нису нисам нисмо забран* избегава*'), 'два|две три четири пет шест седам осам девет десет',
    ['Шта треба да урадите', 'Добро је знати', 'Проверите ово', 'ВИ је изоставила']),
  sk: add('Slovak', 'Slovenčina', /(?<!\p{L})(?:ne(?!moc|de[lľ]|sk[oô]r)\p{L}*|(?:nie|ani|bez|nikdy|nič|žiadn\p{L}*|zákaz\p{L}*|zakáz\p{L}*)(?!\p{L}))/u, 'dva|dve|dvoch|dvakrát tri|troch|trikrát štyri|štyroch päť|piatich šesť|šiestich sedem|siedmich osem|ôsmich deväť|deviatich desať|desiatich',
    ['Čo musíte urobiť', 'Dobré vedieť', 'Skontrolujte to', 'Vynechané umelou inteligenciou']),
  so: add('Somali', 'Soomaali', words("ha ma maaha aan la'aan mamnuuc* haku* laguma lama weligaa"), 'laba|labo saddex afar shan lix toddoba siddeed sagaal toban',
    ['Waxa aad samaynayso', 'Ogow', 'Hubi tan', 'AI way ka tagtay']),
  sv: add('Swedish', 'Svenska', words('inte ej aldrig utan ingen inget inga ingenting förbjud* undvik*'), 'två tre fyra fem sex sju åtta nio tio',
    ['Det här ska du göra', 'Bra att veta', 'Kontrollera detta', 'Utelämnat av AI']),
  cy: add('Welsh', 'Cymraeg', words('ddim dim peidiwch peidio heb ni nid byth na nad nac osgoi* gwahardd*'), 'dau|dwy|ddau|ddwy|ddwywaith|dwywaith tri|tair|thair|teirgwaith pedwar|pedair pump|pum chwech|chwe saith wyth naw deg|deng',
    ['Beth sydd angen i chi ei wneud', 'Da gwybod', 'Gwiriwch hyn', "Wedi'i adael allan gan yr AI"]),
  yo: add('Yoruba', 'Yorùbá', words('má máṣe maṣe ma kò ko kì kìí láìsí èèwọ̀'), 'méjì|meji mẹ́ta|mẹta mẹ́rin|mẹrin márùn|márùn-ún mẹ́fà|mẹfa méje|meje mẹ́jọ|mẹjọ mẹ́sàn|mẹsan mẹ́wàá|mẹwa',
    ['Ohun tí o ní láti ṣe', 'Ó dára láti mọ̀', 'Ṣàyẹ̀wò èyí', 'Ohun tí AI fò']),
};

/** The same words and rules, written the way another country does. */
LANGUAGES['en-GB'] = { ...LANGUAGES.en, name: 'English (British)', own: 'English (UK)' };
LANGUAGES.en = { ...LANGUAGES.en, name: 'English (American)', own: 'English (US)' };
LANGUAGES['es-419'] = { ...LANGUAGES.es, name: 'Spanish (Latin American)', own: 'Español (Latinoamérica)', say: ['Lo que tiene que hacer', 'Bueno saberlo', 'Revise esto', 'Lo que la IA dejó fuera'] };
LANGUAGES.es = { ...LANGUAGES.es, name: 'Spanish (Spain)', own: 'Español (España)' };

const ONTO: Record<string, RegExp> = { ar: /^[وف]?[بلك]?(?:ال)?/, he: /^[ובלכמהש]{1,3}/, am: /^[በለከየ]/ };
/** Numbers from two to ten written as words. */
export function countsIn(text: string, lang: string): string[] {
  const { counts, joined } = LANGUAGES[lang];
  const said = fold(text);
  // Arabic, Hebrew and Amharic write "by", "and", "for" and "the" onto the next word.
  const list = new Set(said.split(/[^\p{L}\p{M}']+/u).flatMap((w) => (ONTO[lang] ? [w, w.replace(ONTO[lang], '')] : [w])));
  return counts.flatMap((ways, i) => (ways.split('|').some((w) => (joined ? said.includes(w) : list.has(w))) ? [String(i + 2)] : []));
}

/** English first, then the rest by the name their own readers look for. */
const rank = (code: string) => (code.startsWith('en') ? '' : LANGUAGES[code].name);
const SCRIPTS = 'Latin Cyrillic Greek Arabic Hebrew Devanagari Bengali Gurmukhi Gujarati Oriya Tamil Telugu Kannada Malayalam Sinhala Thai Khmer Myanmar Georgian Armenian Ethiopic Hangul Han Hiragana Katakana'
  .split(' ').map((name) => ({ name, letter: new RegExp(`\\p{Script=${name}}`, 'u') }));
/** Words in an alphabet the language does not use, which an AI sometimes mixes in. Names, units and links from the original are fine. */
export function strays(text: string, lang: string, source: string): string[] {
  const wrong = SCRIPTS.filter((s) => !s.letter.test(LANGUAGES[lang].own) && !(lang === 'ja' && /ana$/.test(s.name)));
  const there = new Set(source.match(/[\p{L}\p{M}]+/gu));
  const mayStay = (w: string) => /^[A-Z]{1,5}$/.test(w) || (there.has(w) && (w.length <= 3 || w[0] !== w[0].toLowerCase()));
  return [...new Set(text.replace(/\S+(?:@|:\/\/|\.\p{L})\S+/gu, ' ').match(/[\p{L}\p{M}]+/gu))].filter((w) => wrong.some((s) => s.letter.test(w)) && !mayStay(w));
}
export const LANGUAGE_LIST = Object.entries(LANGUAGES).sort(([a], [b]) => rank(a).localeCompare(rank(b), 'en'));
export const isLanguage = (v: unknown): v is string => typeof v === 'string' && Object.hasOwn(LANGUAGES, v);
