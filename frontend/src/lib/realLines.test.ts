import { expect, it } from 'vitest';
import { checkPlain } from './plain';

/** Lines the AI really wrote on 1 January 2027, some tidied: the date order in Chinese and English words in brackets. The checks must accept them, and notice when a fact is taken out. */
const REAL: [string, string, string][] = [
  ["af", "Iemand moet by die huis wees op Saterdag 24 April tussen 10:30 en 14:00 wanneer 'n ingenieur kom besoek.", "Moenie die verwarmer afskakel as die temperatuur onder 5 grade is nie."],
  ["am", "አንድ መሃንዲስ ቅዳሜ 24 ኤፕሪል ከ10:30 እስከ 14:00 ባለው ጊዜ ይመጣል። በዚህ ጊዜ አንድ ሰው ቤት ውስጥ መገኘት አለበት።", "ሙቀቱ ከ5 ዲግሪ በታች ከሆነ ማሞቂያውን አያጥፉ።"],
  ["as", "শনিবাৰ 24 এপ্ৰিলৰ দিনা 10:30 ৰ পৰা 14:00 ৰ মাজত এজন অভিযন্তা আহিব, আৰু ঘৰত কোনোবা এজন থকাটো জৰুৰী।", "যদি উষ্ণতা 5 ডিগ্ৰীৰ তলত থাকে, তেন্তে হিটিং বন্ধ নকৰিব।"],
  ["bg", "Инженер ще дойде на събота 24 април между 10:30 и 14:00 и някой трябва да бъде у дома.", "Не изключвайте отоплението, ако температурата е под 5 градуса."],
  ["bho", "सनीचर 24 अप्रैल के 10:30 अउर 14:00 के बीच एगो इंजीनियर आईल, अउर केहू के घर पर होखल जरूरी बा।", "अगर तापमान 5 डिग्री से कम होखे, त हीटिंग बंद मत करीं।"],
  ["ca", "Un enginyer visitarà la casa el dissabte 24 abril entre les 10:30 i les 14:00, i algú ha d'estar a casa.", "No apagi la calefacció si la temperatura és inferior a 5 graus."],
  ["cs", "V sobotu 24 dubna mezi 10:30 a 14:00 přijde technik a někdo musí být doma.", "Nevypínejte topení, pokud je teplota pod 5 stupni."],
  ["cy", "Bydd peiriannydd yn ymweld ar Sadwrn, 24 Ebrill, rhwng 10:30 a 14:00, a rhaid i rhywun fod gartref.", "Peidiwch â diffodd y gwres os yw'r tymheredd o dan 5 gradd."],
  ["da", "En tekniker kommer på lørdag 24 april mellem 10:30 og 14:00, og der skal være nogen hjemme.", "Sluk ikke for varmen, hvis temperaturen er under 5 grader."],
  ["el", "Ένας μηχανικός θα έρθει το Σάββατο 24 Απριλίου μεταξύ 10:30 και 14:00, και κάποιος πρέπει να είναι στο σπίτι.", "Μην κλείνετε τη θέρμανση αν η θερμοκρασία είναι κάτω από 5 βαθμούς."],
  ["es-419", "Un ingeniero vendrá el sábado 24 de abril entre las 10:30 y las 14:00, y alguien debe estar en casa.", "No apague la calefacción si la temperatura es menor a 5 grados."],
  ["fa", "یک مهندس در شنبه 24 آوریل بین 10:30 و 14:00 می‌آید و یک نفر باید در خانه باشد.", "اگر دما زیر 5 درجه است، گرمایش را خاموش نکنید."],
  ["fi", "Teknikko tulee käymään lauantaina 24 huhtikuuta välillä 10:30 ja 14:00, ja kotona täytyy olla joku.", "Älkää sammuttako lämmitystä, jos lämpötila on alle 5 asteessa."],
  ["ga", "Tiocfaidh innealtóir ar cuairt ar Sathairn, 24 Aibreán, idir 10:30 agus 14:00, agus caithfear duine a bheith sa bhaile.", "Ná múch an teas má tá an teocht faoi 5 céim."],
  ["ha", "Malamin gyara zai zo ranar Asabar 24 Afrilu tsakanin 10:30 zuwa 14:00, kuma dole ne wani ya kasance a gida.", "Kada ku kashe na wuta idan yanayin sanyi ya kasa 5 degrees."],
  ["he", "מהנדס יגיע ביום שבת, 24 אפריל, בין 10:30 ל-14:00, ומישהו חייב להיות בבית.", "אל תכבו את החימום אם הטמפרטורה נמוכה מ-5 מעלות."],
  ["hr", "Inženjer će doći u subotu 24 travnja između 10:30 i 14:00, i netko mora biti kod kuće.", "Ne gasite grijanje ako je temperatura ispod 5 stupnjeva."],
  ["ht", "Yon enjenyè ap vini samdi 24 avril ant 10:30 ak 14:00, epi yon moun dwe lakay la.", "Pa tenyen chofaj la si tanperati a anba 5 degre."],
  ["hu", "Egy mérnök szombat, 24 április között, 10:30 és 14:00 között meg fog látogatni, és valakinek otthon kell lennie.", "Ne kapcsolja le a fűtést, ha a hőmérséklet 5 fok alatt van."],
  ["hy", "Շաբաթ, 24 ապրիլի ժամը 10:30-ից մինչև 14:00-ը միջև կգա ինժեներ, և ինչ-որ մեկը պետք է լինի տանը։", "Մի անջատեք ջեռածանոցը, եթե ջերմաստիճանը 5 աստիճանից ցածր է։"],
  ["ka", "ინჟინერი მოვა შაბათს, 24 აპრილს, 10:30-დან 14:00-მდე და სახლში ვინმე უნდა იყოს.", "არ გამორთოთ გათბობა, თუ ტემპერატურა 5 გრადუსზე ნაკლებია."],
  ["kn", "ಶನಿವಾರ, 24 ಏಪ್ರಿಲ್ ರಂದು 10:30 ಮತ್ತು 14:00 ರ ನಡುವೆ ಒಬ್ಬ ಎಂಜಿನಿಯರ್ ಭೇಟಿ ನೀಡುತ್ತಾರೆ, ಆಗ ಯಾರಾದರೂ ಮನೆಯಲ್ಲಿ ಇರಲೇಬೇಕು.", "ತಾಪಮಾನವು 5 ಡಿಗ್ರಿಗಿಂತ ಕಡಿಮೆ ಇದ್ದರೆ, ಹೀಟಿಂಗ್ ಅನ್ನು ಆಫ್ ಮಾಡಬೇಡಿ."],
  ["mai", "शनि, 24 अप्रैल क' दिन 10:30 सँ 14:00 क' बीच में एकटा इंजीनियर अइत, आ घर पर कोनो एकटा होबय जरूरी अछि।", "यदि तापमान 5 डिग्री सँ कम होय, तँ हीटिंग बंद नहि करब।"],
  ["ml", "ശനിയാഴ്ച 24 ഏപ്രിൽ-ന് 10:30-നും 14:00-നും ഇടയിൽ ഒരു എൻജിനീയർ വരും, ആ സമയത്ത് ആരെങ്കിലും വീട്ടിൽ ഉണ്ടായിരിക്കണം.", "താപനില 5 ഡിഗ്രിയിൽ താഴെയാണെങ്കിൽ ചൂടാക്കുന്ന സംവിധാനം ഓഫ് ചെയ്യരുത്."],
  ["ms", "Seorang jurutera akan datang pada Sabtu 24 April antara 10:30 dan 14:00, dan seseorang mesti ada di rumah.", "Jangan matikan pemanas jika suhu di bawah 5 darjah."],
  ["my", "စနေ, 24 ဧပြီ ရက်နေ့မှာ အင်ဂျင်နီယာတစ်ယောက်ဟာ 10:30 နဲ့ 14:00 ကြား လာရောက်ပါမယ်၊ အဲဒီအချိန်မှာ တစ်ယောက်ယောက် အိမ်မှာ ရှိနေရပါမယ်။", "အပူချိန် 5 ဒီဂရီအောက် လျော့နည်းနေရင် အပူပေးစက်ကို ပိတ်မပစ်ပါနဲ့။"],
  ["nb", "En reparatør kommer lørdag 24 april mellom 10:30 og 14:00, og noen må være hjemme.", "Ikke slå av varmen hvis temperaturen er under 5 grader."],
  ["ne", "शनिबार 24 अप्रिल मा 10:30 र 14:00 को बीचमा एक इन्जिनियर आउनुहुनेछ, र कोही न कोही घरमा हुनुपर्छ।", "यदि तापक्रम 5 डिग्री भन्दा कम छ भने, तातो बनाउने मेसिन निभाउनु हुँदैन।"],
  ["or", "ଶନିବାର, 24 ଅପ୍ରେଲ ଦିନ 10:30 ରୁ 14:00 ମଧ୍ୟରେ ଜଣେ ଇଞ୍ଜିନିୟର ଆସିବେ, ଏବଂ କେହି ଜଣେ ଘରେ ରହିବା ଜରୁରୀ।", "ଯଦି ତାପମାତ୍ରା 5 ଡିଗ୍ରୀରୁ କମ୍ ରହେ, ତେବେ ହିଟର ବନ୍ଦ କରନ୍ତୁ ନାହିଁ।"],
  ["pa", "ਸ਼ਨਿੱਚਰਵਾਰ, 24 ਅਪ੍ਰੈਲ ਨੂੰ 10:30 ਅਤੇ 14:00 ਦੇ ਵਿਚਕਾਰ ਇੱਕ ਇੰਜੀਨੀਅਰ ਆਵੇਗਾ, ਅਤੇ ਕਿਸੇ ਦਾ ਘਰ ਵਿੱਚ ਹੋਣਾ ਜ਼ਰੂਰੀ ਹੈ।", "ਜੇਕਰ ਤਾਪਮਾਨ 5 ਡਿਗਰੀ ਤੋਂ ਘੱਟ ਹੈ, ਤਾਂ ਹੀਟਿੰਗ ਬੰਦ ਨਾ ਕਰੋ।"],
  ["ps", "یو انجینر به په شنبه 24 اپریل د 10:30 او 14:00 ترمنځ راشي، او یو څوک باید په کور کې وي.", "که تودوخه له 5 ډګرونو څخه لاندې وي، نو تودوخه مه بندوئ."],
  ["ro", "Un inginer va veni sâmbătă, 24 aprilie, între 10:30 și 14:00, și cineva trebuie să fie acasă.", "Nu opriți încălzirea dacă temperatura este sub 5 grade."],
  ["sd", "هڪ انجنيئر ڇنڇر 24 اپريل تي 10:30 کان 14:00 جي وچ ۾ ايندو، ۽ ڪنهن جو گهر ۾ هجڻ ضروري آهي.", "جيڪڏهن گرمي 5 ڊگري کان گهٽ آهي ته گرم ڪرڻ واري مشين کي بند نه ڪريو."],
  ["si", "ඉංජිනේරුවෙකු සෙනසුරාදා 24 අප්රේල් දින 10:30 සහ 14:00 අතර පැමිණෙන අතර, යමෙකු නිවසේ සිටිය යුතුය.", "උෂ්ණත්වය අංශක 5 ට වඩා අඩු නම් රත් කිරීමේ යන්ත්‍රය ක්‍රියා විරහිත නොකරන්න."],
  ["so", "Injineer ayaa imaan doona Sabti 24 Abriil inta u dhaxaysa 10:30 iyo 14:00, qofna waa inuu guriga joogaa.", "Ha damin kuleyliyaha haddii heerkulku ka hooseeyo 5 darajo."],
  ["sr", "Инжењер ће доћи у субота, 24 април, између 10:30 и 14:00, и неко мора бити код куће.", "Не искључујте грејање ако је температура испод 5 степени."],
  ["sv", "En tekniker kommer på lördag 24 april mellan 10:30 och 14:00, och någon måste vara hemma.", "Stäng inte av värmen om temperaturen är under 5 grader."],
  ["zh-Hant", "工程師會在4月24日星期六 10:30 到 14:00 之間來訪，屆時必須有人在家。", "如果溫度低於 5 度，請不要關掉暖氣。"],
];
it.each(REAL)('reads a good line in %s', (lang, visit, heating) => {
  const clean = { lost: [], added: [], lostNot: false, strays: [] };
  expect(checkPlain('An engineer will visit on Saturday 24 April between 10:30 and 14:00, and someone must be at home.', visit, lang)).toEqual(clean);
  expect(checkPlain('Do not turn off the heating if the temperature is under 5 degrees.', heating, lang)).toEqual(clean);
  expect(checkPlain('An engineer will visit on Saturday 24 April between 10:30 and 14:00, and someone must be at home.', visit.replace('10:30', '11:30'), lang).lost).toContain('10:30');
});
