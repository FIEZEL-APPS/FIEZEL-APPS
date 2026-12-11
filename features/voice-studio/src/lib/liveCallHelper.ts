import { toPhoneticRomaji, renderFuriganaHtml, stripEmojisAndEmotWords } from './japanesePhonetics.js';
import { toPhoneticPinyin, renderMandarinRubyHtml, containsHanzi } from './mandarinPhonetics.ts';

export interface BeginnerReplyCard {
  id: string;
  badgeId: string;
  badgeTh: string;
  tier: 'easy' | 'mission' | 'rescue' | 'cambridge_model';
  text: string;
  pronunciation: string;
  hintId: string;
  hintTh: string;
  hintEn?: string;
  meaningId?: string;
  meaningTh?: string;
  meaningEn?: string;
  tierLabelId?: string;
  tierLabelTh?: string;
  contextAnchorId?: string;
  contextAnchorTh?: string;
  wordBreakdown?: Array<{ word: string; reading: string; meaningId: string }>;
  isRealtimeAi?: boolean;
  isOfflineFallback?: boolean;
}

export interface LiveTranslationResult {
  text: string;
  pronunciation: string;
  translationId: string;
  translationTh: string;
  translationJa?: string;
  translationZh?: string;
  translationEn?: string;
  translationLocale?: string;
  furiganaHtml?: string;
}

export interface ExtractedUserContext {
  city: string;
  companion: string;
  companionId: string;
  favoritePlace: string;
  favoritePlaceId: string;
  drinkOrder: string;
  drinkOrderId: string;
  afterPlan: string;
  afterPlanId: string;
  studyTopic: string;
  studyTopicId: string;
  tripPlace: string;
  foodItem: string;
  foodItemId: string;
}

const KNOWN_UTTERANCE_TRANSLATIONS: Array<{
  match: string;
  pronunciation: string;
  translationId: string;
  translationTh: string;
}> = [
  {
    match: "hey, good to hear your voice! let's just hang out and talk naturally today. how's your day going so far, anything fun or crazy happen lately?",
    pronunciation: "Hei, gud tu hir yor vois! Lets jast heng aut end tok ne-ce-re-li tudei. Hauz yor dei gou-ing sou far, e-ni-ting fan or krei-zi he-pen leit-li?",
    translationId:
      'Hei, senang dengar suaramu! Yuk kita ngobrol santai aja hari ini. Gimana harimu sejauh ini, lagi ada cerita seru atau sibuk apa belakangan ini?',
    translationTh:
      'เฮ้ ดีใจที่ได้ยินเสียงนะ! วันนี้มาคุยเล่นสบายๆ กันดีกว่า วันนี้เป็นยังไงบ้าง ช่วงนี้มีเรื่องอะไรสนุกๆ เล่าไหม?',
  },
  {
    match: "lovely to have you on the line! let's skip the textbook formalities and have a real conversation. tell me, how has your week been treating you?",
    pronunciation: "Lav-li tu hev yu on de lain! Lets skip de tekst-buk for-me-li-tiz end hev e riel kon-ver-sei-syen. Tel mi, hau hez yor wik bin tri-ting yu?",
    translationId:
      'Senang sekali bisa mengobrol denganmu! Mari lewati formalitas buku teks dan ngobrol santai saja. Ceritakan, bagaimana minggumu sejauh ini?',
    translationTh:
      'ดีใจที่ได้คุยกันนะคะ! ข้ามพิธีรีตองแบบในตำราแล้วมาคุยกันจริงๆ ดีกว่า เล่าให้ฟังหน่อย สัปดาห์นี้เป็นอย่างไรบ้างคะ?',
  },
  {
    match: 'あ、来てくれたんだね！今日は堅苦しい勉強じゃなくて、普通に楽しくおしゃべりしようよ。今日どんな一日だった？何か面白いことあった？',
    pronunciation: 'A, kite kuretan da ne! Kyou wa katakurushii benkyou janakute, futsuu ni tanoshiku oshaberi shiyou yo. Kyou donna ichinichi datta? Nanika omoshiroi koto atta?',
    translationId:
      'Eh, kamu datang juga! Hari ini nggak usah belajar yang kaku-kaku, kita ngobrol santai dan seru-seruan aja yuk. Gimana harimu tadi, ada kejadian menarik nggak?',
    translationTh:
      'อ้าว มาแล้วเหรอ! วันนี้ไม่ต้องเรียนแบบเกร็งๆ หรอก มาคุยเล่นสนุกๆ กันเถอะ วันนี้เป็นยังไงบ้าง มีเรื่องอะไรน่าสนใจไหม?',
  },
  {
    match: 'よっ、お疲れ！今日は授業っぽく堅くならずに、友達感覚でゆるく喋ろうや。最近どうなん、何かハマってることとかある？',
    pronunciation: 'Yo, otsukare! Kyou wa jugyou ppoku kataku narazu ni, tomodachi kankaku de yuruku shaberou ya. Saikin dounan, nanika hamatteru koto toka aru?',
    translationId:
      'Yo, semangat ya! Hari ini nggak usah kaku kayak lagi di kelas, kita ngobrol santai kayak teman aja yuk. Gimana kabar lu belakangan, lagi suka atau sibuk ngapain nih?',
    translationTh:
      'โย่ว เหนื่อยไหมน้อง! วันนี้ไม่ต้องเกร็งเหมือนอยู่ในห้องเรียน มาคุยชิลๆ แบบเพื่อนกันดีกว่า ช่วงนี้เป็นไงบ้าง กำลังอินกับเรื่องอะไรอยู่หรือเปล่า?',
  },
  {
    match: '嗨，你来啦！我是小糯米，今天咱们别搞得像上课那么严肃，就像朋友一样随便聊聊吧！你今天过得怎么样，刚才在忙啥呢？',
    pronunciation: 'Hāi, nǐ lái la! Wǒ shì Xiǎo Nuòmǐ, jīntiān zánmen bié gǎo de xiàng shàngkè nàme yánsù, jiù xiàng péngyou yíyàng suíbiàn liáoliao ba! Nǐ jīntiān guò de zěnmeyàng, gāngcái zài máng shá ne?',
    translationId:
      'Hai, kamu datang! Aku Xiao Mochi, hari ini kita nggak usah serius kayak lagi di kelas ya, ngobrol santai kayak teman aja yuk! Gimana harimu, barusan lagi sibuk ngapain nih?',
    translationTh:
      'ไฮ มาแล้วเหรอ! ฉันเสี่ยวโนโมจินะ วันนี้ไม่ต้องซีเรียสเหมือนเรียนในห้องหรอก มาคุยเล่นสบายๆ แบบเพื่อนกันดีกว่า! วันนี้เป็นยังไงบ้าง เมื่อกี้ทำอะไรอยู่เอ่ย?',
  },
  {
    match: "yo what's good fam! leave that stiff textbook robot voice at the door, if your grammar slips, i'm calling it out on the spot. talk to me for real, what part of english been tripping you up lately?",
    pronunciation: "Yo wots gud fem! Liv det stif tekstbuk robot vois et de dor.",
    translationId:
      'Yo apa kabar bro! Tinggalin suara buku teks kaku itu di luar, kalau grammar-mu kepleset, langsung kutegur di tempat. Ngomong jujur sama gua, bagian bahasa Inggris mana yang paling bikin lu pusing belakangan ini?',
    translationTh:
      'โย่ ว่าไงพวก! ทิ้งเสียงพูดแข็งๆ แบบหุ่นยนต์ตำราเรียนไว้ข้างนอกเลย ถ้าไวยากรณ์พลาดฉันทักเดี๋ยวนั้นเลยนะ บอกมาตรงๆ ช่วงนี้ภาษาอังกฤษเรื่องไหนทำปวดหัวที่สุด?',
  },
  {
    match: "oh brilliant, you actually picked up. don't even think about giving me stiff textbook answers today, i'll catch every slip. tell me honestly, which english grammar rule has been giving you the biggest headache?",
    pronunciation: "Ou brilyent, yu ekcueli pikd ap. Dount iven tingk ebaut giving mi stif tekstbuk ensers tudei.",
    translationId:
      'Oh baguslah, akhirnya kamu angkat juga. Jangan coba-coba kasih jawaban buku teks yang kaku hari ini, setiap selip bakal langsung kutangkap. Jujur padaku, aturan grammar Inggris mana yang paling bikin kepalamu pusing?',
    translationTh:
      'โอ้ ยอดเยี่ยม รับสายสักทีนะ วันนี้อย่าคิดตอบแบบท่องตำราแข็งๆ เชียวล่ะ ฉันจับได้ทุกจุดแน่ บอกมาตามตรง กฎไวยากรณ์ภาษาอังกฤษข้อไหนทำปวดหัวที่สุดคะ?',
  },
  {
    match: 'あんたやっと来たわね！教科書ロボットみたいな堅苦しい日本語で話したら、その場でツッコミ入れるからね。ねえ正直に言いなさい、最近日本語の文法や助詞でどこが一番モヤモヤしてるの？',
    pronunciation: 'Anta yatto kita wa ne! Kyoukasho robotto mitaina katakurushii nihongo de hanashitara, sonoba de tsukkomi ireru kara ne. Nee shoujiki ni iinasai, saikin nihongo no bunpou ya joshi de doko ga ichiban moyamoya shiteru no?',
    translationId:
      'Akhirnya nongol juga kamu! Awas ya kalau ngomong bahasa Jepang kaku kayak robot buku teks, langsung kusindir di tempat! Ayo jujur dulu sama aku, belakangan ini bagian grammar atau partikel Jepang mana yang paling bikin kamu pusing?',
    translationTh:
      'กว่าจะโผล่มาได้นะเธอ! ถ้าขืนพูดภาษาญี่ปุ่นแข็งทื่อเป็นหุ่นยนต์ท่องตำราล่ะก็ โดนฉันสวนเดี๋ยวนั้นแน่ บอกมาตรงๆ เลย ช่วงนี้ไวยากรณ์หรือคำช่วยภาษาญี่ปุ่นตรงไหนที่ทำให้งงที่สุด?',
  },
  {
    match: 'おう、やっと来たやん！教科書丸暗記のカチカチ日本語で喋ったら、その場で『なんでやねん！』ってツッコミ入れるで。で、ぶっちゃけ最近日本語の文法とか助詞でどこが一番ムズいん？',
    pronunciation: 'Ou, yatto kita yan! Kyoukasho maruanki no kachikachi nihongo de shabettara, sonoba de "nandeyanen!" tte tsukkomi ireru de. De, butchake saikin nihongo no bunpou toka joshi de doko ga ichiban muzuin?',
    translationId:
      'Woi, akhirnya nongol juga lu! Kalau lu ngomong bahasa Jepang kaku hasil hafalan buku teks, langsung gua celetukin "Nandeyanen!" di tempat ya. Ngomong-ngomong jujur nih, belakangan ini bagian grammar atau partikel Jepang mana yang paling susah buat lu?',
    translationTh:
      'โอ้ว มาสักทีนะพวก! ถ้าขืนพูดภาษาญี่ปุ่นแข็งโป๊กแบบท่องจำตำราล่ะก็ โดนตบมุก "นันเดะยะเน็น!" เดี๋ยวนั้นเลยนะ ว่าแต่พูดตรงๆ ช่วงนี้ไวยากรณ์หรือคำช่วยญี่ปุ่นตัวไหนยากสุดสำหรับเอ็ง?',
  },
  {
    match: '哎哟喂，总算上线啦！我是小糯米。今天可别拿课本里那种死板的话糊弄我啊，声调一歪我当场就给你揪出来！跟姐说实话，最近学中文哪块儿最让你头疼？',
    pronunciation: 'Āiyōwèi, zǒngsuàn shàngxiàn la! Wǒ shì Xiǎo Nuòmǐ.',
    translationId:
      'Aduh, akhirnya online juga kamu! Aku Xiao Mochi. Hari ini jangan coba-coba ngomong kaku kayak buku teks ya, begitu nadamu miring sedikit langsung kutangkap di tempat! Jujur sama kakak, bagian bahasa Mandarin mana yang belakangan ini paling bikin kamu pusing?',
    translationTh:
      'ไอ้หยา ออนไลน์สักทีนะ! พี่เสี่ยวโนโมจิเองจ้า วันนี้อย่าเอาประโยคแข็งๆ ในตำรามาพูดเชียวล่ะ ถ้าเสียงวรรณยุกต์เพี้ยนนิดเดียวพี่จับแก้ทันทีเลย! บอกความจริงมา ช่วงนี้เรียนภาษาจีนเรื่องไหนปวดหัวที่สุด?',
  },
  {
    match: "yo, what's good fam! coach alex on the line. ain't no stiff robot talk in here, if your grammar's trippin', i'ma check it real quick. tell me straight up: what english rule been messin' with your head lately, or what we talkin' 'bout today?",
    pronunciation: "Yo, wots gud fem! Kouch Aleks on de lain. Eint nou stif robot tok in hir.",
    translationId:
      'Yo, apa kabar bro! Coach Alex di sini. Nggak ada obrolan robot kaku di sini, kalau grammar-mu ngaco, langsung gua koreksi cepat di tempat. Jujur aja sama gua: aturan bahasa Inggris apa yang paling bikin pusing akhir-akhir ini, atau mau bahas apa kita hari ini?',
    translationTh:
      'โย่ ว่าไงพวก! โค้ชอเล็กซ์อยู่ในสายแล้ว ที่นี่ไม่มีคุยแข็งทื่อแบบหุ่นยนต์นะ ถ้าไวยากรณ์หลุดเมื่อไหร่ฉันเบรกแก้ให้ทันที บอกมาตรงๆ เลย ช่วงนี้เรื่องไหนในภาษาอังกฤษทำปวดหัวที่สุด หรือวันนี้เราจะคุยเรื่องอะไรกันดี?',
  },
  {
    match: "right then, glad you've finally dialed in. i've got your braincore dossier right in front of me, so don't even try hiding behind safe one-word answers. tell me honestly, which grammar point has been giving you the biggest headache lately, or shall we dive straight into your week?",
    pronunciation: "Rait den, gled yuv faineli daield in. Aiv got yor Breinkor dosier rait in frant ov mi.",
    translationId:
      'Nah begitu dong, akhirnya nyambung juga. Catatan Braincore-mu ada persis di depanku, jadi jangan coba-coba sembunyi pakai jawaban satu kata yang aman ya. Jujur padaku, materi grammar mana yang paling bikin kamu pusing belakangan ini, atau kita langsung bahas minggumu?',
    translationTh:
      'เอาล่ะ ดีใจที่โทรเข้ามาสักที แฟ้มข้อมูล Braincore ของคุณอยู่ตรงหน้าฉันแล้ว เพราะงั้นอย่าคิดหลบหลังคำตอบสั้นๆ คำเดียวเชียวนะ บอกมาตามตรงเลย ช่วงนี้ไวยากรณ์เรื่องไหนทำปวดหัวที่สุด หรือจะเล่าเรื่องสัปดาห์นี้เลยดีคะ?',
  },
  {
    match: 'ちょっと、やっと来たわね！あなたのBraincoreの記録、全部見てあるんだから。変な日本語でごまかしたらその場でビシッと止めるわよ。正直に言いなさい、最近一番モヤモヤしてる文法や助詞は何？それとも今日の出来事から話す？',
    pronunciation: 'Chotto, yatto kita wa ne! Anata no Braincore no kiroku, zenbu mite aru n dakara.',
    translationId:
      'Heh, akhirnya nongol juga kamu! Catatan Braincore-mu sudah kubaca semuanya lho. Kalau coba ngeles pakai bahasa Jepang yang aneh, langsung kustop tegas di tempat! Ayo ngaku jujur, grammar atau partikel apa yang paling bikin kamu bingung belakangan ini? Atau mau cerita kejadian hari ini dulu?',
    translationTh:
      'นี่ กว่าจะมาได้นะ! บันทึก Braincore ของเธอฉันอ่านดูหมดแล้วนะ ถ้าพูดภาษาญี่ปุ่นแปลกๆ กลบเกลื่อนฉันเบรกทันทีเลย บอกมาตรงๆ ช่วงนี้ไวยากรณ์หรือคำช่วยตัวไหนที่ยังงงที่สุด? หรือจะเล่าเรื่องวันนี้ก่อนดี?',
  },
  {
    match: 'おっ、来たやん後輩！お前のBraincoreのデータ、バッチリ見といたで。変な直訳したら秒でツッコミ入れるから覚悟しときや！で、ぶっちゃけ最近どの文法や言葉が一番ムズいん？何でも言うてみ！',
    pronunciation: 'O, kita yan kouhai! Omae no Braincore no deeta, batchiri mitoita de.',
    translationId:
      'Woi, nongol juga lu! Data Braincore lu udah gua cek tuntas nih. Kalau lu ngomong terjemahan mentah yang ngaco, dalam hitungan detik langsung gua skakmat ya, siap-siap aja! Jujur deh, belakangan ini grammar atau kosakata bagian mana yang paling bikin lu puyeng? Cerita aja semuanya!',
    translationTh:
      'โอ้ มาแล้วเหรอน้อง! ข้อมูล Braincore ของเอ็ง รุ่นพี่เช็กมาเรียบร้อยแล้วนะ ถ้าเผลอแปลตรงตัวเพี้ยนๆ มา โดนเบรกในเสี้ยววินาทีแน่ เตรียมใจไว้เลย! ว่าแต่พูดตรงๆ ช่วงนี้ไวยากรณ์หรือศัพท์เรื่องไหนยากสุด? เล่ามาได้เลย!',
  },
  {
    match: '哎哟，总算上线啦！我是小糯米。你的Braincore学习档案我都瞄过一眼了，今天要是声调跑偏或者乱造词儿，我可当场就给你揪出来啊！跟姐说实话，最近学中文哪块儿最让你头疼？咱们今天聊点儿啥？',
    pronunciation: 'Āiyō, zǒngsuàn shàngxiàn la! Wǒ shì Xiǎo Nuòmǐ.',
    translationId:
      'Aduh, akhirnya online juga kamu! Aku Xiao Mochi. Catatan belajar Braincore-mu sudah kucek lho-hari ini kalau nadamu melenceng atau ngarang kata sendiri, langsung kutangkap di tempat ya! Jujur sama kakak, bagian bahasa Mandarin mana yang paling bikin kepalamu pusing akhir-akhir ini? Kita mau ngobrolin apa hari ini?',
    translationTh:
      'ไอ้หยา ออนไลน์สักทีนะ! พี่เสี่ยวโนโมจิเองจ้า แฟ้มเรียน Braincore ของเธอพี่แอบส่องมาหมดแล้ว วันนี้ถ้าเสียงวรรณยุกต์เพี้ยนหรือแต่งคำมั่วๆ พี่จับแก้คาหนังคาเขาเลยนะ! บอกความจริงมา ช่วงนี้ภาษาจีนเรื่องไหนทำปวดหัวสุด? วันนี้เราจะคุยเรื่องอะไรกันดี?',
  },
  {
    match: "hey! glad you're on the line. no stiff textbook voice today-if your grammar slips, i'm stopping you on the spot. what's on your mind today?",
    pronunciation: "Hei! Gled yur on de lain. Nou stif tekstbuk vois tudei.",
    translationId:
      'Hei! Bagus kamu sudah nyambung. Hari ini dilarang pakai suara buku teks kaku-kalau grammar-mu meleset, langsung kutegur di tempat ya. Lagi mikirin apa hari ini?',
    translationTh:
      'เฮ้! ดีใจที่โทรมา วันนี้ห้ามพูดเกร็งแบบตำราเรียนนะ ถ้าไวยากรณ์หลุดเมื่อไหร่ ฉันเบรกทันที วันนี้มีเรื่องอะไรในหัวเล่ามาได้เลย?',
  },
  {
    match: "welcome. i've reviewed your braincore profile, so i know your strengths and where your grammar tends to slip. tell me, what challenge did you tackle this week?",
    pronunciation: 'Welkam. Aiv rivyud yor Breinkor profail.',
    translationId:
      'Selamat datang. Aku sudah memeriksa profil Braincore-mu, jadi aku tahu di mana kekuatanmu dan di mana grammar-mu sering terpeleset. Ceritakan, tantangan apa yang kamu hadapi minggu ini?',
    translationTh:
      'ยินดีต้อนรับค่ะ ฉันดูโปรไฟล์ Braincore ของคุณแล้ว รู้ทั้งจุดแข็งและจุดที่ไวยากรณ์ของคุณมักพลาด เล่าให้ฟังหน่อยค่ะ สัปดาห์นี้คุณรับมือกับความท้าทายอะไรมา?',
  },
  {
    match: 'あら、来たわね。あなたの得意なところも、助詞や活用でつまずきやすい癖もちゃんと把握してるわよ。変な日本語を使ったらすぐ止めるから覚悟してね。今日は何から話す？',
    pronunciation: 'Ara, kita wa ne. Anata no tokui na tokoro mo...',
    translationId:
      'Ara, datang juga kamu. Aku sudah tahu bagian mana yang kamu jago, dan kebiasaan salah partikel atau konjugasi yang sering kamu ulang. Kalau bahasa Jepangmu aneh, langsung kustop di tempat ya! Hari ini mau bahas apa dulu?',
    translationTh:
      'อ้าว มาแล้วเหรอ ฉันรู้หมดแล้วนะว่าเธอเก่งตรงไหน และชอบพลาดคำช่วยหรือผันกริยาตรงไหน ถ้าพูดภาษาญี่ปุ่นแปลกๆ ฉันเบรกทันทีนะ เตรียมใจไว้เลย วันนี้จะคุยเรื่องอะไรก่อนดี?',
  },
  {
    match: 'おっ、来たな後輩！お前の得意なパターンも、うっかり間違えやすい文法も全部チェック済みだぞ。変な直訳したらすぐツッコミ入れるからな！で、今日は何の話する？',
    pronunciation: 'O, kita na kouhai! Omae no tokui na pataan mo...',
    translationId:
      'Woi, nongol juga lu! Bagian yang lu udah jago sama jebakan grammar yang sering bikin lu kepleset udah gua cek semua nih. Kalau lu ngomong terjemahan mentah yang salah, langsung gua potong di tempat ya! Gimana, hari ini mau ngobrolin apa?',
    translationTh:
      'โอ้ มาแล้วเหรอน้อง! จุดที่เอ็งเก่งกับไวยากรณ์ที่ชอบพลาด รุ่นพี่เช็กมาหมดแล้วนะ ถ้าเผลอพูดแปลตรงตัวผิดๆ มา ฉันเบรกทันทีเลยนะ! ว่าไง วันนี้จะคุยเรื่องอะไรกันดี?',
  },
  {
    match: '你好！我是小糯米（xiao mochi）。很高兴和你一起练习中文！不管是声调还是生词，只要有不确定的地方，我都会耐心地帮你纠正。今天你想聊点儿什么？',
    pronunciation: 'Nǐ hǎo! Wǒ shì Xiǎo Nuòmǐ.',
    translationId:
      'Halo! Aku Xiao Mochi. Senang sekali bisa berlatih bahasa Mandarin bersamamu! Baik masalah nada maupun kata baru, jika ada yang kurang tepat, aku akan membantumu memperbaikinya dengan sabar. Hari ini kamu ingin mengobrol apa?',
    translationTh:
      'สวัสดีครับ! ผมคือเสี่ยวโนโมจิ ดีใจมากที่ได้ฝึกภาษาจีนด้วยกันครับ! ไม่ว่าจะเป็นเรื่องวรรณยุกต์หรือคำศัพท์ใหม่ ผมพร้อมช่วยแนะนำอย่างใจเย็นเสมอ วันนี้อยากคุยเรื่องอะไรดีครับ?',
  },
  {
    match: 'good morning. this is the speaking module of the international english language testing system. i will be your examiner today. may i confirm your full name, please?',
    pronunciation: 'Gud morning. Dis iz de Spiking modyul.',
    translationId:
      'Selamat pagi. Ini adalah modul Speaking dari International English Language Testing System. Saya akan menjadi penguji Anda hari ini. Boleh saya konfirmasi nama lengkap Anda?',
    translationTh:
      'สวัสดีตอนเช้าครับ นี่คือพาร์ทการพูดของระบบทดสอบภาษาอังกฤษนานาชาติ IELTS ผมจะเป็นผู้คุมสอบของคุณในวันนี้ ขอทราบชื่อ-นามสกุลเต็มของคุณด้วยครับ?',
  },
  {
    match: 'where do you live',
    pronunciation: 'Hai der! Nais tu tok wit yu tudei. Wer du yu liv, end hu du yu liv wit et hom?',
    translationId:
      'Halo! Senang mengobrol denganmu hari ini. Di mana rumahmu (tempat tinggalmu), dan dengan siapa kamu tinggal di rumah?',
    translationTh:
      'สวัสดีครับ! ดีใจที่ได้คุยกันวันนี้ บ้านของคุณอยู่ที่ไหน และที่บ้านอาศัยอยู่กับใครครับ?',
  },
  {
    match: 'what is your favorite place near your house',
    pronunciation:
      'Det sauns laik e lav-li pleis tu liv! Wot iz yer fei-vrit pleis nier yer haus, laik e park or e lokal kafe?',
    translationId:
      'Terdengar seperti tempat yang nyaman untuk ditinggali! Apa tempat favorit di dekat rumahmu, seperti taman atau kafe lokal?',
    translationTh:
      'ฟังดูเป็นสถานที่ที่น่าอยู่มากเลยครับ! สถานที่โปรดใกล้ๆ บ้านของคุณคือที่ไหนเหรอ เช่น สวนสาธารณะหรือคาเฟ่?',
  },
  {
    match: 'how long have you lived there',
    pronunciation:
      'Det sauns laik e lav-li nei-ber-hud! Heving plei-ses laik det nier yer haus iz ve-ri kon-vi-ni-ent. Hau long hev yu livd der?',
    translationId:
      'Terdengar seperti lingkungan yang sangat nyaman! Punya tempat seperti itu di dekat rumah pasti memudahkan. Sudah berapa lama kamu tinggal di sana?',
    translationTh:
      'ฟังดูเป็นย่านที่น่าอยู่มากเลย! มีสถานที่แบบนั้นอยู่ใกล้บ้านคงสะดวกมาก คุณอาศัยอยู่ที่นั่นมานานแค่ไหนแล้ว?',
  },
  {
    match: 'what do you usually do there on weekends',
    pronunciation:
      'Going der sounds so ri-lek-sing! Wot du yu yu-zju-e-li du der on wik-ends, end hu du yu go wit?',
    translationId:
      'Pergi ke sana terdengar sangat menenangkan! Apa yang biasanya kamu lakukan di sana saat akhir pekan, dan bersama siapa kamu pergi?',
    translationTh:
      'การไปที่นั่นฟังดูผ่อนคลายมากเลย! ปกติคุณทำอะไรที่นั่นในวันหยุดสุดสัปดาห์ และไปกับใครครับ?',
  },
  {
    match: 'what would you like to drink today',
    pronunciation:
      'Hey der! Gud tu si yu et de kafe. Wot wud yu laik tu dringk tudei, end wot ar yu duing after awer kofi?',
    translationId:
      'Halo! Senang bertemu kamu di kafe. Kamu ingin minum apa hari ini, dan apa rencanamu setelah kita ngopi?',
    translationTh:
      'สวัสดี! ดีใจที่ได้เจอกันที่คาเฟ่ วันนี้คุณอยากดื่มอะไร และหลังจากดื่มกาแฟเสร็จคุณมีแผนจะทำอะไรต่อ?',
  },
  {
    match: 'what is your presentation topic about',
    pronunciation:
      'Wan ais la-tei kaming rait ap! Best of lak pri-pering yer pre-zen-tei-syen. Wot iz yer pre-zen-tei-syen topik ebaut?',
    translationId:
      'Satu es kopi susu segera siap! Semoga sukses menyiapkan presentasi bersama timmu sore ini. Apa topik presentasi kalian?',
    translationTh:
      'ลาเต้เย็น 1 แก้วได้แล้วครับ! ขอให้การเตรียมงานนำเสนอกับทีมช่วงบ่ายนี้ราบรื่นนะ หัวข้อที่นำเสนอเกี่ยวกับเรื่องอะไรครับ?',
  },
  {
    match: 'what are you and your friend studying at the library',
    pronunciation:
      'Got it, wan hot kofi kaming ap! Wot ar yu end yer frend stadi-ing et de lai-bre-ri?',
    translationId:
      'Siap, satu kopi panas! Apa yang akan kamu pelajari bersama temanmu di perpustakaan?',
    translationTh:
      'รับทราบ กาแฟร้อน 1 แก้วครับ! วันนี้จะไปติววิชาอะไรกับเพื่อนที่ห้องสมุดเอ่ย?',
  },
  {
    match: 'what topics are you covering today',
    pronunciation:
      'Kaming rait ap! En ais la-tei iz e greit cois bi-for stadi-ing. Wot topiks ar yu ka-ve-ring tudei?',
    translationId:
      'Segera disiapkan! Pilihan minuman yang tepat sebelum belajar. Topik atau materi apa yang sedang kamu bahas hari ini?',
    translationTh:
      'ได้เลยครับ! เป็นตัวเลือกที่ดีมากก่อนไปอ่านหนังสือ วันนี้คุณกำลังทบทวนหัวข้ออะไรอยู่เหรอ?',
  },
  {
    match: 'how long are you staying at the library',
    pronunciation:
      'Nais! Tu meik de sen-tens kom-plit, yu ken sei det. Hau long ar yu stei-ing et de lai-bre-ri tudei?',
    translationId:
      'Bagus! Berapa lama kamu berencana belajar di perpustakaan hari ini?',
    translationTh:
      'ดีเลย! วันนี้คุณวางแผนจะอ่านหนังสือที่ห้องสมุดนานแค่ไหนครับ?',
  },
  {
    match: 'when is your presentation',
    pronunciation:
      'Det iz e ve-ri in-tres-ting topik! Wen iz yer pre-zen-tei-syen, end hau du yu fil ebaut it?',
    translationId:
      'Itu topik yang sangat menarik! Kapan jadwal presentasimu, dan bagaimana perasaanmu mempersiapkannya?',
    translationTh:
      'นั่นเป็นหัวข้อที่น่าสนใจมาก! คุณต้องนำเสนอเมื่อไหร่ และรู้สึกอย่างไรบ้างกับการเตรียมตัว?',
  },
  {
    match: 'where did you go, and what was the best part',
    pronunciation:
      'Welkam bek! Ai herd yu tuk e syort trip last wik-end. Wer did yu go, end wot woz de best part of yer wik-end?',
    translationId:
      'Selamat datang kembali! Kudengar kamu sempat bepergian akhir pekan lalu. Ke mana kamu pergi, dan apa bagian paling seru dari akhir pekanmu?',
    translationTh:
      'ยินดีต้อนรับกลับ! ได้ข่าวว่าสุดสัปดาห์ก่อนคุณไปเที่ยวมา ไปที่ไหนมาครับ และอะไรคือส่วนที่ประทับใจที่สุด?',
  },
  {
    match: 'which dish was your favorite',
    pronunciation:
      'Det sauns laik en o-sem wik-end! Strit fud in de maun-ten er iz de best. Wic disy woz yer fei-vrit?',
    translationId:
      'Terdengar seperti akhir pekan yang luar biasa! Kuliner lokal memang paling nikmat. Hidangan mana yang paling kamu sukai?',
    translationTh:
      'ฟังดูเป็นวันหยุดสุดสัปดาห์ที่ยอดเยี่ยมเลย! ชอบเมนูไหนมากที่สุดครับ?',
  },
  {
    match: 'who did you go with',
    pronunciation:
      'Det sauns laik e wan-der-ful wik-end! Hu did yu go wit, end wot woz yer fei-vrit part?',
    translationId:
      'Terdengar seperti akhir pekan yang menyenangkan! Bersama siapa kamu pergi ke sana, dan apa bagian favoritmu?',
    translationTh:
      'ฟังดูเป็นวันหยุดสุดสัปดาห์ที่ยอดเยี่ยมมาก! คุณไปเที่ยวกับใคร และชอบส่วนไหนมากที่สุด?',
  },
  {
    match: 'would you like to visit there again',
    pronunciation:
      'Det fud sauns so di-li-syes! Wud yu laik tu vi-zit der e-gen nekst ho-li-dei?',
    translationId:
      'Makanan itu terdengar sangat lezat! Apakah kamu ingin berkunjung ke sana lagi pada liburan berikutnya?',
    translationTh:
      'อาหารฟังดูน่าอร่อยมาก! วันหยุดครั้งหน้าคุณอยากกลับไปเที่ยวที่นั่นอีกไหม?',
  },
  {
    match: 'do you think remote work increases productivity',
    pronunciation:
      'Let as muv on tu Part Tri. Du yu tingk ri-mot werk in-kri-ses pro-dak-ti-vi-ti, or daz it wi-ken tiim ko-la-bo-rei-syen?',
    translationId:
      'Mari lanjut ke Bagian 3. Menurutmu apakah kerja jarak jauh meningkatkan produktivitas, atau justru melemahkan kolaborasi tim?',
    translationTh:
      'มาต่อกันที่ส่วนที่ 3 คุณคิดว่าการทำงานทางไกลช่วยเพิ่มประสิทธิภาพ หรือทำให้ความร่วมมือในทีมลดลง?',
  },
  {
    match: 'regulate remote work hours',
    pronunciation:
      'Ek-se-lent poin. Du yu tingk ga-vern-ments syud re-gyu-leit ri-mot werk awers in de fyu-cer?',
    translationId:
      'Poin yang sangat tajam. Menurutmu apakah pemerintah atau perusahaan perlu mengatur jam kerja jarak jauh di masa depan?',
    translationTh:
      'เป็นประเด็นที่ยอดเยี่ยมมาก คุณคิดว่ารัฐบาลหรือบริษัทควรกำหนดชั่วโมงการทำงานทางไกลในอนาคตไหม?',
  },
  {
    match: 'allow hybrid schedules in the future',
    pronunciation:
      'Ek-se-lent poin. Du yu tingk kam-pe-nis syud e-lau hai-brid ske-juls in de fyu-cer?',
    translationId:
      'Poin yang sangat baik. Menurutmu apakah perusahaan sebaiknya menerapkan jadwal kerja hibrida di masa depan?',
    translationTh:
      'ประเด็นยอดเยี่ยมมาก คุณคิดว่าบริษัทควรใช้รูปแบบการทำงานแบบไฮบริดในอนาคตไหม?',
  },
  {
    match: 'いらっしゃいませ！ご注文はお決まりですか',
    pronunciation:
      'Irasshaimase! Go-chuumon wa o-kimari desu ka? Kyou no o-susume wa hotto koohii to chiizukeeki desu yo.',
    translationId:
      'Selamat datang! Apakah pesanan Anda sudah ditentukan? Rekomendasi hari ini adalah kopi panas dan cheesecake.',
    translationTh:
      'ยินดีต้อนรับค่ะ! รับอะไรดีคะ? เมนูแนะนำวันนี้คือกาแฟร้อนกับชีสเค้กค่ะ',
  },
  {
    match: '店内でお召し上がりですか',
    pronunciation:
      'Kashikomarimashita! Hotto koohii to chiizukeeki desu ne. Tennai de o-meshiagari desu ka?',
    translationId:
      'Baik, pesanan diterima! Apakah ingin dinikmati di dalam kafe (makan di sini), atau dibawa pulang?',
    translationTh:
      'รับทราบค่ะ! จะรับประทานที่ร้าน หรือรับกลับบ้านดีคะ?',
  },
  {
    match: 'お砂糖とミルクはお使いになりますか',
    pronunciation:
      'Hotto koohii desu ne! O-satou to miruku wa o-tsukai ni narimasu ka?',
    translationId:
      'Baik, kopi panas ya! Apakah Anda ingin menggunakan gula dan susu?',
    translationTh:
      'กาแฟร้อนนะคะ! รับน้ำตาลกับนมด้วยไหมคะ?',
  },
  {
    match: 'ごゆっくりどうぞ',
    pronunciation:
      'Kashikomarimashita! O-seki made o-mochi shimasu node, go-yukkuri douzo. Kyou wa kore kara o-dekake desu ka?',
    translationId:
      'Baik! Pesanan akan kami antar ke meja Anda, silakan bersantai. Apakah setelah ini Anda ada rencana bepergian?',
    translationTh:
      'รับทราบค่ะ! เดี๋ยวจะนำไปเสิร์ฟที่โต๊ะนะคะ วันนี้หลังจากนี้มีแผนจะไปไหนต่อไหมคะ?',
  },
  {
    match: 'お疲れさま！最近、大学のレポートで忙しそうだね',
    pronunciation:
      'Otsukaresama! Saikin, daigaku no repooto de isogashisou da ne. Nanika komatte iru koto wa aru?',
    translationId:
      'Halo, semangat ya! Akhir-akhir ini kamu terlihat sibuk dengan laporan kampus. Apakah ada hal yang sedang menyulitkanmu?',
    translationTh:
      'เหนื่อยหน่อยนะ! ช่วงนี้ดูยุ่งกับรายงานมหาวิทยาลัยเลย มีอะไรที่กำลังกังวลอยู่หรือเปล่า?',
  },
  {
    match: '今週の金曜日、図書館で一緒に練習しない',
    pronunciation:
      'Ii shitsumon da ne! Mainichi sanjuppun zutsu juuyou na bunpou o fukushuu suru no ga o-susume da yo. Konshuu no kinyoubi, toshokan de issho ni renshuu shinai?',
    translationId:
      'Pertanyaan yang bagus! Aku sarankan mengulang tata bahasa penting 30 menit setiap hari. Jumat minggu ini, mau latihan bersama di perpustakaan?',
    translationTh:
      'เป็นคำถามที่ดีเลย! แนะนำให้ทบทวนไวยากรณ์สำคัญวันละ 30 นาทีนะ วันศุกร์นี้มาฝึกด้วยกันที่ห้องสมุดไหม?',
  },
  {
    match: 'まずは教科書のまとめから一緒に始めようか',
    pronunciation:
      'Naruhodo, raishuu tesuto ga aru n da ne! Mazu wa kyoukasho no matome kara issho ni hajimeyou ka?',
    translationId:
      'Begitu ya, minggu depan ada ujian! Bagaimana kalau kita mulai belajar bersama dari rangkuman buku teks dulu?',
    translationTh:
      'อย่างนี้นี่เอง สัปดาห์หน้ามีสอบสินะ! เรามาเริ่มจากสรุปเนื้อหาในหนังสือเรียนกันก่อนดีไหม?',
  },
];

const ENGLISH_WORD_PHONETICS: Record<string, string> = {
  i: 'Ai',
  "i'd": 'Aid',
  "i'm": 'Aim',
  "i've": 'Aiv',
  you: 'yu',
  your: 'yer',
  we: 'wi',
  our: 'awer',
  my: 'mai',
  me: 'mi',
  they: 'dei',
  their: 'der',
  it: 'it',
  is: 'iz',
  are: 'ar',
  am: 'em',
  was: 'woz',
  were: 'wer',
  have: 'hev',
  has: 'hez',
  had: 'hed',
  do: 'du',
  does: 'daz',
  did: 'did',
  will: 'wil',
  would: 'wud',
  could: 'kud',
  should: 'syud',
  can: 'ken',
  to: 'tu',
  of: 'of',
  in: 'in',
  on: 'on',
  at: 'et',
  for: 'for',
  with: 'wit',
  from: 'from',
  about: 'e-baut',
  after: 'af-ter',
  before: 'bi-for',
  near: 'nier',
  around: 'e-raund',
  because: 'bi-koz',
  although: 'ol-do',
  however: 'hau-e-ver',
  while: 'wail',
  and: 'end',
  or: 'or',
  but: 'bat',
  so: 'so',
  the: 'de',
  a: 'e',
  an: 'en',
  this: 'dis',
  that: 'det',
  there: 'der',
  here: 'hier',
  where: 'wer',
  what: 'wot',
  who: 'hu',
  when: 'wen',
  why: 'wai',
  how: 'hau',
  which: 'wic',
  live: 'liv',
  lived: 'livd',
  living: 'li-ving',
  house: 'haus',
  home: 'hom',
  apartment: 'e-part-ment',
  neighborhood: 'nei-ber-hud',
  city: 'si-ti',
  center: 'sen-ter',
  town: 'taun',
  village: 'vi-lij',
  quiet: 'kwa-yet',
  comfortable: 'kam-fer-te-bel',
  peaceful: 'pis-ful',
  convenient: 'kon-vi-ni-ent',
  family: 'fe-mi-li',
  parents: 'pe-rents',
  brother: 'bra-der',
  sister: 'sis-ter',
  mother: 'ma-der',
  father: 'fa-der',
  friend: 'frend',
  friends: 'frends',
  team: 'tiim',
  colleagues: 'ko-ligs',
  favorite: 'fei-vrit',
  place: 'pleis',
  places: 'plei-ses',
  park: 'park',
  green: 'grin',
  local: 'lo-kal',
  cafe: 'ka-fei',
  coffee: 'ko-fi',
  shop: 'syop',
  market: 'mar-ket',
  night: 'nait',
  morning: 'mor-ning',
  afternoon: 'af-ter-nun',
  evening: 'iv-ning',
  weekend: 'wik-end',
  weekends: 'wik-ends',
  walk: 'wok',
  walking: 'wo-king',
  jogging: 'jo-ging',
  relax: 'ri-leks',
  relaxing: 'ri-lek-sing',
  read: 'rid',
  reading: 'ri-ding',
  book: 'buk',
  books: 'buks',
  usually: 'yu-zju-e-li',
  often: 'o-fen',
  always: 'ol-weis',
  sometimes: 'sam-taims',
  every: 'ev-ri',
  day: 'dei',
  days: 'deis',
  week: 'wik',
  weeks: 'wiks',
  month: 'mant',
  months: 'mants',
  year: 'yir',
  years: 'yirs',
  since: 'sins',
  childhood: 'caild-hud',
  born: 'born',
  like: 'laik',
  love: 'lav',
  loved: 'lavd',
  enjoy: 'en-joi',
  really: 'ri-li',
  very: 've-ri',
  much: 'mac',
  many: 'me-ni',
  little: 'li-tel',
  bit: 'bit',
  more: 'mor',
  most: 'most',
  best: 'best',
  good: 'gud',
  great: 'greit',
  nice: 'nais',
  wonderful: 'wan-der-ful',
  awesome: 'o-sem',
  lovely: 'lav-li',
  cozy: 'ko-zi',
  delicious: 'di-li-syes',
  tasty: 'teis-ti',
  spicy: 'spai-si',
  sweet: 'swit',
  warm: 'worm',
  hot: 'hot',
  cold: 'kold',
  iced: 'aisd',
  latte: 'la-tei',
  tea: 'ti',
  matcha: 'ma-ca',
  milk: 'milk',
  sugar: 'syu-ger',
  please: 'plis',
  thank: 'tengk',
  thanks: 'tengks',
  meeting: 'mi-ting',
  prepare: 'pri-per',
  preparing: 'pri-pe-ring',
  presentation: 'pre-zen-tei-syen',
  topic: 'to-pik',
  topics: 'to-piks',
  project: 'pro-jek',
  digital: 'di-ji-tal',
  marketing: 'mar-ke-ting',
  social: 'so-syel',
  media: 'mi-di-ya',
  technology: 'tek-no-lo-ji',
  clean: 'klin',
  energy: 'e-ner-ji',
  business: 'biz-nis',
  english: 'ing-glisy',
  japanese: 'je-pe-nis',
  grammar: 'gre-mer',
  speaking: 'spi-king',
  conversation: 'kon-ver-sei-syen',
  study: 'sta-di',
  studying: 'sta-di-ing',
  library: 'lai-bre-ri',
  hours: 'awers',
  hour: 'awer',
  two: 'tu',
  three: 'tri',
  five: 'faiv',
  ten: 'ten',
  tomorrow: 'tu-mo-ro',
  today: 'tu-dei',
  yesterday: 'yes-ter-dei',
  last: 'last',
  next: 'nekst',
  went: 'went',
  go: 'go',
  going: 'go-ing',
  visited: 'vi-zi-ted',
  visit: 'vi-zit',
  ate: 'eit',
  eat: 'it',
  eating: 'i-ting',
  took: 'tuk',
  take: 'teik',
  photos: 'fo-tos',
  pictures: 'pik-cers',
  mountains: 'maun-tens',
  mountain: 'maun-ten',
  beach: 'bic',
  street: 'strit',
  food: 'fud',
  dish: 'disy',
  satay: 'sa-tei',
  fried: 'fraid',
  rice: 'rais',
  noodles: 'nu-dels',
  soup: 'sup',
  remote: 'ri-mot',
  work: 'werk',
  working: 'wer-king',
  hybrid: 'hai-brid',
  schedule: 'ske-jul',
  schedules: 'ske-juls',
  company: 'kam-pe-ni',
  companies: 'kam-pe-nis',
  employees: 'em-plo-yis',
  productivity: 'pro-dak-ti-vi-ti',
  collaboration: 'ko-la-bo-rei-syen',
  balance: 'be-lens',
  saves: 'seivs',
  time: 'taim',
  think: 'tingk',
  believe: 'bi-liv',
  opinion: 'o-pin-yen',
  agree: 'e-gri',
  yes: 'yes',
  no: 'no',
  sure: 'syur',
  definitely: 'de-fi-nit-li',
  speak: 'spik',
  slower: 'slo-wer',
  repeat: 'ri-pit',
  again: 'e-gen',
  help: 'help',
  tell: 'tel',
  plan: 'plen',
  planning: 'ple-ning',
  holiday: 'ho-li-dei',
  trip: 'trip',
};

const EXTRA_ENGLISH_WORD_PHONETICS: Record<string, string> = {
  practice: 'prek-tis',
  practicing: 'prek-ti-sing',
  practiced: 'prek-tist',
  speak: 'spik',
  speaking: 'spi-king',
  spoke: 'spok',
  spoken: 'spo-ken',
  english: 'ing-glisy',
  japanese: 'je-pe-niz',
  chinese: 'cai-niz',
  mandarin: 'men-de-rin',
  conditional: 'kon-di-syo-nel',
  grammar: 'gre-mer',
  vocabulary: 'vo-ke-byu-le-ri',
  pronunciation: 'pro-nan-si-ei-syen',
  sentence: 'sen-tens',
  sentences: 'sen-ten-ses',
  conversation: 'kon-ver-sei-syen',
  question: 'kwes-cen',
  questions: 'kwes-cens',
  answer: 'en-ser',
  answers: 'en-sers',
  meaning: 'mi-ning',
  meanings: 'mi-nings',
  explain: 'eks-plein',
  example: 'ig-zem-pel',
  examples: 'ig-zem-pels',
  yesterday: 'yes-ter-dei',
  tomorrow: 'tu-mo-ro',
  today: 'tu-dei',
  tonight: 'tu-nait',
  restaurant: 'res-te-ront',
  delicious: 'di-li-syes',
  breakfast: 'brek-fest',
  lunch: 'lanc',
  dinner: 'di-ner',
  library: 'lai-bre-ri',
  university: 'yu-ni-ver-si-ti',
  campus: 'kem-pes',
  school: 'skul',
  office: 'o-fis',
  study: 'sta-di',
  studying: 'sta-di-ing',
  studied: 'sta-did',
  work: 'werk',
  working: 'wer-king',
  worked: 'werkt',
  meeting: 'mi-ting',
  project: 'pro-jekt',
  schedule: 'ske-jul',
  weather: 'we-der',
  raining: 'rei-ning',
  rainy: 'rei-ni',
  sunny: 'sa-ni',
  interesting: 'in-tres-ting',
  important: 'im-por-tent',
  different: 'dif-rent',
  difficult: 'di-fi-kelt',
  easy: 'i-zi',
  simple: 'sim-pel',
  natural: 'ne-ce-rel',
  naturally: 'ne-ce-re-li',
  actually: 'ek-cu-e-li',
  definitely: 'de-fi-nit-li',
  probably: 'pro-be-bli',
  nervous: 'ner-ves',
  confident: 'kon-fi-dent',
  confidently: 'kon-fi-dent-li',
  mistake: 'mis-teik',
  mistakes: 'mis-teiks',
  wrong: 'rong',
  right: 'rait',
  correct: 'ke-rekt',
  better: 'be-ter',
  worst: 'werst',
  improve: 'im-pruv',
  improved: 'im-pruvd',
  improving: 'im-pru-ving',
  hobby: 'ho-bi',
  hobbies: 'ho-biz',
  travel: 'tre-vel',
  traveling: 'tre-ve-ling',
  traveled: 'tre-veld',
  vacation: 'vei-kei-syen',
  movie: 'mu-vi',
  movies: 'mu-viz',
  music: 'myu-zik',
  song: 'song',
  songs: 'songs',
  game: 'geim',
  games: 'geims',
  listen: 'li-sen',
  listening: 'li-se-ning',
  listened: 'li-send',
  watch: 'woc',
  watching: 'wo-cing',
  watched: 'woct',
  visit: 'vi-zit',
  visited: 'vi-zi-ted',
  visiting: 'vi-zi-ting',
  decide: 'di-said',
  decided: 'di-sai-ded',
  start: 'start',
  started: 'star-ted',
  finish: 'fi-nisy',
  finished: 'fi-nisyt',
  learn: 'lern',
  learning: 'ler-ning',
  learned: 'lernd',
  forget: 'for-get',
  forgot: 'for-got',
  remember: 'ri-mem-ber',
  think: 'tingk',
  thinking: 'ting-king',
  thought: 'tot',
  bought: 'bot',
  brought: 'brot',
  caught: 'kot',
  taught: 'tot',
  might: 'mait',
  light: 'lait',
  write: 'rait',
  writing: 'rai-ting',
  written: 'ri-ten',
  please: 'pliz',
  sorry: 'so-ri',
  excuse: 'iks-kyuz',
  thank: 'tengk',
  thanks: 'tengks',
  welcome: 'wel-kem',
  hello: 'he-lo',
  everyone: 'ev-ri-wan',
  someone: 'sam-wan',
  anyone: 'e-ni-wan',
  something: 'sam-ting',
  anything: 'e-ni-ting',
  everything: 'ev-ri-ting',
  nothing: 'na-ting',
  together: 'tu-ge-der',
  already: 'ol-re-di',
  almost: 'ol-most',
  enough: 'i-naf',
  instead: 'in-sted',
  though: 'do',
  through: 'tru',
  drink: 'dringk',
  drinking: 'dring-king',
  order: 'or-der',
  ordered: 'or-derd',
  ordering: 'or-de-ring',
  hot: 'hot',
  iced: 'aist',
  ice: 'ais',
  latte: 'la-tei',
  matcha: 'ma-ca',
  tea: 'ti',
  water: 'wo-ter',
  food: 'fud',
  eat: 'it',
  eating: 'i-ting',
  ate: 'eit',
  sleep: 'slip',
  sleeping: 'sli-ping',
  slept: 'slept',
  weekend_s: 'wik-ends',
  saturday: 'se-ter-dei',
  sunday: 'san-dei',
  monday: 'man-dei',
  tuesday: 'tyuz-dei',
  wednesday: 'wenz-dei',
  thursday: 'terz-dei',
  friday: 'frai-dei',
  sushi: 'su-syi',
  ramen: 'ra-men',
  karaoke: 'ka-ra-o-ke',
  photography: 'fo-to-gre-fi',
  museum: 'myu-zi-em',
  station: 'stei-syen',
  airport: 'er-port',
  subway: 'sab-wei',
  hotel: 'ho-tel',
  umbrella: 'am-bre-la',
  concert: 'kon-sert',
  festival: 'fes-ti-vel',
  people: 'pi-pel',
  person: 'per-sen',
  time: 'taim',
  times: 'taims',
  story: 'sto-ri',
  happy: 'he-pi',
  tired: 'ta-yerd',
  excited: 'ik-sai-ted',
  relaxed: 'ri-lekst',
  calm: 'kam',
  bus: 'bas',
  train: 'trein',
  car: 'kar',
  slides: 'slaids',
  ready: 're-di',
  presentation: 'pre-zen-tei-syen',
  marketing: 'mar-ke-ting',
  digital: 'di-ji-tel',
  social: 'so-syel',
  media: 'mi-di-e',
  technology: 'tek-no-lo-ji',
  clean: 'klin',
  energy: 'e-ner-ji',
  communication: 'ke-myu-ni-kei-syen',
  class: 'klas',
  prepare: 'pri-per',
  prepared: 'pri-perd',
  preparing: 'pri-pe-ring',
  sound: 'saund',
  sounds: 'saunds',
  went: 'went',
  want: 'wont',
  wanted: 'won-ted',
  wanting: 'won-ting',
  goes: 'goz',
  going: 'go-ing',
  got: 'got',
  hours: 'awers',
  hour: 'awer',
  two: 'tu',
  three: 'tri',
  one: 'wan',
  first: 'ferst',
  last: 'last',
  next: 'nekst',
  chicken: 'ci-ken',
  warm: 'worm',
  rice: 'rais',
  dish: 'disy',
  satay: 'sa-tei',
  fried: 'fraid',
  still: 'stil',
  bit: 'bit',
  stiff: 'stif',
  robot: 'ro-bot',
  voice: 'vois',
  door: 'dor',
  late: 'leit',
  lately: 'leit-li',
  fam: 'fem',
  said: 'sed',
  know: 'no',
  just: 'jast',
  sure: 'syur',
  even: 'i-ven',
  also: 'ol-so',
  only: 'on-li',
  well: 'wel',
  yes: 'yes',
  no: 'no',
  maybe: 'mei-bi',
  really: 'ri-li',
  actually_2: 'ek-cu-e-li',
  "don't": 'dont',
  "didn't": 'di-dent',
  "won't": 'wont',
  "can't": 'kent',
  "isn't": 'i-zent',
  "aren't": 'arent',
  "wasn't": 'wo-zent',
  "weren't": 'we-rent',
  "haven't": 'he-vent',
  "hasn't": 'he-zent',
  "couldn't": 'ku-dent',
  "wouldn't": 'wu-dent',
  "shouldn't": 'syu-dent',
  "it's": 'its',
  "that's": 'dets',
  "there's": 'ders',
  "what's": 'wots',
  "let's": 'lets',
  "you're": 'yur',
  "we're": 'wir',
  "they're": 'deir',
  "he's": 'hiz',
  "she's": 'syiz',
  "i'll": 'ail',
  "you'll": 'yul',
  "we'll": 'wil',
  approach: 'e-prouc',
  approaches: 'e-prou-cis',
  approached: 'e-prouct',
  approaching: 'e-prou-cing',
  makes: 'meiks',
  make: 'meik',
  made: 'meid',
  making: 'mei-king',
  takes: 'teiks',
  take: 'teik',
  taken: 'tei-ken',
  taking: 'tei-king',
  them: 'dem',
  these: 'diz',
  those: 'doz',
  than: 'den',
  then: 'den',
  fret: 'fret',
  darling: 'dar-ling',
  faster: 'fas-ter',
  consistently: 'kon-sis-tent-li',
  consistent: 'kon-sis-tent',
  pick: 'pik',
  picked: 'pikt',
  sense: 'sens',
  habit: 'he-bit',
  habits: 'he-bits',
  daily: 'dei-li',
  shadowing: 'sye-do-ing',
  routine: 'ru-tin',
  fluent: 'flu-ent',
  fluently: 'flu-ent-li',
  fluency: 'flu-en-si',
  pronounce: 'pro-nauns',
  correctly: 'ke-rekt-li',
  teach: 'tic',
  teaches: 'ti-cis',
  teaching: 'ti-cing',
  teacher: 'ti-cer',
  watches: 'wo-cis',
  research: 'ri-serc',
  researching: 'ri-ser-cing',
  careful: 'ker-ful',
  carefully: 'ker-fu-li',
  "they'll": 'deil',
  "you've": 'yuv',
};

const COMBINED_ENGLISH_PHONETICS: Record<string, string> = {
  ...ENGLISH_WORD_PHONETICS,
  ...EXTRA_ENGLISH_WORD_PHONETICS,
};

function phoneticizeUnknownEnglishWord(word: string): string {
  // Keep short all-caps acronyms (TV, AI, OK, DJ) intact
  if (/^[A-Z]{2,4}$/.test(word)) return word;
  const CH_TOKEN = '\uE001';
  let w = word.toLowerCase().replace(/\u2019/g, "'");
  if (w.length <= 2) return w;
  w = w
    .replace(/tion\b/g, 'syen')
    .replace(/sion\b/g, 'syen')
    .replace(/cian\b/g, 'syen')
    .replace(/(?:cious|tious)\b/g, 'syes')
    .replace(/ous\b/g, 'es')
    .replace(/ment\b/g, 'ment')
    .replace(/ness\b/g, 'nes')
    .replace(/ing\b/g, 'ing')
    .replace(/^kn/g, 'n')
    .replace(/^wr/g, 'r')
    .replace(/eigh/g, 'ei')
    .replace(/igh/g, 'ai')
    .replace(/augh/g, 'o')
    .replace(/ough/g, 'o')
    .replace(/tch/g, CH_TOKEN)
    .replace(/sh/g, 'sy')
    .replace(/ch/g, CH_TOKEN)
    .replace(/th/g, 't')
    .replace(/ph/g, 'f')
    .replace(/qu/g, 'kw')
    .replace(/wh/g, 'w')
    .replace(/ck/g, 'k')
    .replace(/dg(?=[eiy])/g, 'j')
    .replace(/([aiou])([bcdfghjklmnpqrstvwxyz])e(s?)\b/g, (_m, v, c, s) => {
      const longV = v === 'a' ? 'ei' : v === 'i' ? 'ai' : v === 'o' ? 'ou' : 'yu';
      return `${longV}${c}${s}`;
    })
    .replace(/ee|ea/g, 'i')
    .replace(/oo/g, 'u')
    .replace(/ou|ow/g, 'au')
    .replace(/ai|ay/g, 'ei')
    .replace(/au|aw/g, 'o')
    .replace(/oa/g, 'o')
    .replace(/c(?=[eiy])/g, 's')
    .replace(/c/g, 'k')
    .split(CH_TOKEN)
    .join('c')
    .replace(/age\b/g, 'ej')
    .replace(/x/g, 'ks')
    .replace(/([^aeiou])y\b/g, '$1i')
    .replace(/([^aeiou])e\b/g, '$1')
    .replace(/([b-df-hj-np-tv-z])\1+/g, '$1');
  return w;
}

export function approximateEnglishPhoneticId(text: string): string {
  const normalized = (text || '')
    .replace(/\u2019/g, "'")
    .replace(/([A-Za-z])[-\u2013\u2014]+([A-Za-z])/g, '$1, $2');
  const phraseModified = normalized
    .replace(/\bI'd like\b/gi, 'Aid laik')
    .replace(/\bI would like\b/gi, 'Ai wud laik')
    .replace(/\bCould you\b/gi, 'Kud yu')
    .replace(/\bWould you\b/gi, 'Wud yu')
    .replace(/\bDo you\b/gi, 'Du yu')
    .replace(/\bHow long\b/gi, 'Hau long')
    .replace(/\bOn the other hand\b/gi, 'On de a-der hend');

  return phraseModified.replace(/[A-Za-z']+/g, (word) => {
    const lower = word.toLowerCase();
    if (COMBINED_ENGLISH_PHONETICS[lower]) {
      const mapped = COMBINED_ENGLISH_PHONETICS[lower];
      if (word[0] === word[0].toUpperCase() && word[0] !== word[0].toLowerCase()) {
        return mapped.charAt(0).toUpperCase() + mapped.slice(1);
      }
      return mapped;
    }
    const phonetic = phoneticizeUnknownEnglishWord(word);
    if (word[0] === word[0].toUpperCase() && word[0] !== word[0].toLowerCase()) {
      return phonetic.charAt(0).toUpperCase() + phonetic.slice(1);
    }
    return phonetic;
  });
}

export function approximateJapaneseRomaji(text: string): string {
  return toPhoneticRomaji(text);
}

/**
 * Single Source of Truth for reading guides ("Cara Baca") across Live HUD,
 * History transcripts, BeginnerAnswerAssistant, vocab pills, and Workbench Pop-ups.
 */
export function resolveUnifiedPronunciation(
  rawText: string,
  targetLang?: 'en' | 'ja' | 'zh',
  explicitPronunciation?: string,
  learnerLocale?: string
): string {
  const clean = stripEmojisAndEmotWords(rawText || '').trim();
  if (!clean) return '';

  const hasKanaOrKanji = /[\u3040-\u30ff]/.test(clean);
  const hasHanzi = containsHanzi(clean);
  if (!hasKanaOrKanji && !hasHanzi && looksAlreadyIndonesian(clean)) {
    return '';
  }
  const effectiveLang: 'en' | 'ja' | 'zh' =
    targetLang === 'ja' || hasKanaOrKanji
      ? 'ja'
      : targetLang === 'zh' || hasHanzi
        ? 'zh'
        : 'en';

  if (effectiveLang === 'ja') {
    const det = toPhoneticRomaji(clean).replace(/[\u3040-\u30ff\u4e00-\u9faf]/g, '').trim();
    if (det) return det;
  } else if (effectiveLang === 'zh') {
    const det = toPhoneticPinyin(clean).replace(/[\u4e00-\u9fff]/g, '').trim();
    if (det) return det;
  } else {
    let rawLoc = learnerLocale || '';
    if (!rawLoc && typeof window !== 'undefined') {
      try {
        const qs = new URLSearchParams(window.location.search);
        rawLoc =
          qs.get('lang') ||
          localStorage.getItem('fz_lang') ||
          localStorage.getItem('fz_ui_lang') ||
          '';
      } catch {
        // Ignore storage errors
      }
    }
    const loc = String(rawLoc || 'id').toLowerCase().split(/[-_]/)[0];
    // Deterministic EN phoneticizer is tailored to Indonesian orthography; avoid leaking it to th/ja/zh UI
    if (loc === 'id') {
      const det = approximateEnglishPhoneticId(clean).trim();
      if (det) return det;
    }
  }

  const fallback = (explicitPronunciation || '').trim();
  if (!fallback || /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff]/.test(fallback)) return '';
  if (
    effectiveLang === 'en' &&
    fallback.toLowerCase().replace(/[^a-z0-9]/g, '') ===
      clean.toLowerCase().replace(/[^a-z0-9]/g, '')
  ) {
    return '';
  }
  return fallback;
}

function approximateJapaneseToIndonesian(text: string): string {
  // 1. Greetings & Introductions
  if (text.includes('お話しできて') && (text.includes('嬉しい') || text.includes('うれしい'))) {
    return 'Hai! Senang banget bisa ngobrol hari ini! Mau cerita tentang hal seru hari ini, ayo kita ngobrol santai! Akhir-akhir ini gimana kabarmu?';
  }
  if (text.includes('お返事ありがとう') || (text.includes('どんな一日') && text.includes('楽しいこと'))) {
    return 'Terima kasih sudah membalas! Hari ini seperti apa harimu? Ada kejadian seru atau menyenangkan?';
  }
  if (text.includes('名前を教えてくれて') || text.includes('これからよろしく')) {
    return 'Terima kasih sudah memberi tahu namamu! Senang berkenalan denganmu, mari berteman baik ya!';
  }
  if (text.includes('はじめまして')) {
    return 'Halo! Senang berkenalan denganmu. Mari mengobrol santai bersama!';
  }
  if (text.includes('こんばんは') || text.includes('夜のお喋り')) {
    return 'Selamat malam! Asyik juga ya ngobrol malam-malam begini. Hari ini sudah lelah beraktivitas, ada kabar baik apa?';
  }

  // 2. Empathetic reactions & Daily chat
  if (text.includes('そういう日もある') && (text.includes('食べた美味しいもの') || text.includes('美味しいもの'))) {
    return 'Wajar kok, kadang ada hari seperti itu! Kalau begitu, mau cerita makanan enak apa yang kamu santap hari ini?';
  }
  if (text.includes('嫌なこと') || text.includes('愚痴')) {
    return 'Pasti melelahkan ya ada hal yang bikin kesal. Cerita santai saja semampumu, aku siap mendengarkan kok!';
  }
  if (text.includes('お仕事') || (text.includes('お疲れ様') && text.includes('無理しすぎない'))) {
    return 'Lagi sibuk pekerjaan ya? Semangat dan istirahat yang cukup ya, jangan memaksakan diri!';
  }
  if (text.includes('気にしないで') || text.includes('全然大丈夫')) {
    return 'Sama sekali tidak apa-apa kok! Aku senang banget bisa ngobrol begini, jadi jangan sungkan ya!';
  }
  if (text.includes('全然そんなことない') || (text.includes('一生懸命') && text.includes('素敵'))) {
    return 'Sama sekali tidak aneh kok! Usahamu yang giat berbicara bahasa Jepang itu luar biasa keren!';
  }
  if (text.includes('冗談') || (text.includes('日本語が上手') && text.includes('証拠'))) {
    return 'Bisa bercanda seperti itu membuktikan kemampuan bahasa Jepangmu makin hebat dan luwes! Mau bahas apa lagi?';
  }
  if (text.includes('素晴らしい夢') || text.includes('どんな仕事')) {
    return 'Itu impian yang luar biasa! Pekerjaan atau bidang seperti apa yang ingin kamu jalani di Jepang nanti?';
  }
  if (text.includes('接客') || text.includes('お仕事体験') || text.includes('職種')) {
    return 'Bisa mencoba bidang pelayanan atau magang pengalaman kerja ya! Ada bidang pekerjaan yang membuatmu penasaran?';
  }

  // 3. Food & Drinks
  if (text.includes('鮭') && text.includes('カレー')) {
    return 'Kari salmon enak banget ya! Bumbu rempahnya menggugah selera. Kamu suka tingkat kepedasan seperti apa?';
  }
  if (text.includes('鮭') && (text.includes('刺身') || text.includes('焼き魚'))) {
    return 'Ikan salmon ya! Dimakan mentah (sashimi) atau dipanggang sama-sama lezat. Kamu paling suka olahan yang mana?';
  }
  if (text.includes('魚料理') || (text.includes('魚') && text.includes('料理法'))) {
    return 'Masakan ikan memang lezat! Khususnya kamu suka jenis ikan apa atau dimasak dengan gaya apa?';
  }
  if (text.includes('塩気') || text.includes('ご飯が進む') || text.includes('ご飯のお供')) {
    return 'Lauk gurih yang bikin nambah nasi terus ya! Aku juga suka banget. Kamu punya lauk pendamping nasi favorit lainnya?';
  }
  if (text.includes('一番美味しかった') || text.includes('最近食べたもので')) {
    return 'Dari semua makanan yang kamu coba baru-baru ini, mana yang paling enak rasanya?';
  }
  if (text.includes('ラーメン') || text.includes('スープ')) {
    return 'Ramen hangat memang paling juara! Kamu paling suka kuah yang gurih kaldu atau miso?';
  }
  if (text.includes('寿司') || text.includes('お寿司')) {
    return 'Sushi segar memang lezat! Apa jenis sushi atau isian favoritmu?';
  }
  if (text.includes('砂糖') || text.includes('ミルク') || text.includes('ブラック')) {
    return 'Apakah Anda ingin menambahkan gula dan susu pada kopi Anda?';
  }
  if (text.includes('店内') || text.includes('持ち帰り')) {
    return 'Apakah pesanan ingin dinikmati di dalam kafe atau dibawa pulang?';
  }
  if (text.includes('コーヒー') && text.includes('ください')) {
    return 'Tolong berikan saya satu kopi hangat dan cheesecake.';
  }

  // 4. Weekend & Activities
  if (text.includes('今週末') || (text.includes('週末') && text.includes('予定'))) {
    return 'Ngomong-ngomong, akhir pekan ini kamu punya agenda atau rencana seru apa?';
  }
  if (text.includes('金曜日') || text.includes('図書館')) {
    return 'Bagaimana kalau hari Jumat ini kita latihan bersama di perpustakaan?';
  }
  if (text.includes('教科書') || text.includes('まとめ')) {
    return 'Bagaimana kalau kita mulai belajar bersama dari rangkuman buku teks dulu?';
  }
  if (text.includes('テスト') || text.includes('勉強')) {
    return 'Karena minggu depan ada ujian, bagaimana sebaiknya saya belajar?';
  }
  if (text.includes('趣味') || text.includes('休みの日')) {
    return 'Apa hobi atau hal seru yang biasa kamu lakukan saat hari libur?';
  }
  if (text.includes('旅行') || text.includes('どこに行きたい')) {
    return 'Jalan-jalan keliling tempat baru pasti seru! Daerah mana di Jepang yang paling ingin kamu kunjungi?';
  }

  // 5. Language clarifications
  if (text.includes('分からない言葉') || text.includes('もう一回教えて')) {
    return 'Apakah tadi ada kosakata atau kalimat yang belum kamu pahami artinya? Coba beri tahu, bagian mana yang belum jelas?';
  }
  if (text.includes('どの言葉の意味') || text.includes('教えてくれるだけで')) {
    return 'Tentu boleh! Cukup beri tahu kata mana yang artinya belum kamu mengerti, nanti aku jelaskan artinya.';
  }
  if (text.includes('「気にしないで」は') && text.includes('インドネシア語で')) {
    return 'Dalam bahasa Indonesia, "気にしないで" artinya "Jangan dipikirkan / Tidak apa-apa kok". Ada kata lain yang ingin kamu ketahui?';
  }
  if (text.includes('いつでも聞いて') || text.includes('また何か分からないこと')) {
    return 'Iya betul sekali! Kalau ada kosakata atau kalimat yang belum kamu mengerti lagi, tanyakan saja kapan pun ya!';
  }
  if (text.includes('もう一度') || text.includes('ゆっくり')) {
    return 'Maaf, tolong ucapkan sekali lagi dengan lebih pelan.';
  }

  // 6. Generic conversational questions or statements (NEVER dump raw string)
  if (text.includes('？') || text.includes('?') || text.includes('か') || text.includes('どう')) {
    return 'Mochi menanyakan pendapat dan ceritamu lebih lanjut. Silakan jawab santai ya!';
  }
  return 'Mochi menanggapi ceritamu dengan ramah dan hangat.';
}

function approximateJapaneseToThai(text: string): string {
  if (text.includes('お話しできて') && (text.includes('嬉しい') || text.includes('うれしい'))) {
    return 'สวัสดีครับ! ดีใจมากที่ได้คุยกันวันนี้ มีเรื่องอะไรสนุกๆ มาคุยกันสบายๆ ได้เลยนะ!';
  }
  if (text.includes('お返事ありがとう') || (text.includes('どんな一日') && text.includes('楽しいこと'))) {
    return 'ขอบคุณที่ตอบกลับครับ! วันนี้เป็นอย่างไรบ้าง มีเรื่องสนุกๆ อะไรเกิดขึ้นไหม?';
  }
  if (text.includes('名前を教えてくれて') || text.includes('これからよろしく')) {
    return 'ขอบคุณที่บอกชื่อนะครับ! ยินดีที่ได้รู้จัก มาเป็นเพื่อนที่ดีต่อกันนะ!';
  }
  if (text.includes('気にしないで') || text.includes('全然大丈夫')) {
    return 'ไม่เป็นไรเลยครับ สบายใจได้ ดีใจมากที่ได้คุยกัน ไม่ต้องคิดมากนะครับ!';
  }
  if (text.includes('？') || text.includes('?') || text.includes('か') || text.includes('どう')) {
    return 'โมจิกำลังถามความคิดเห็นของคุณอยู่ ตอบได้สบายๆ เลยครับ!';
  }
  return 'โมจิตอบรับเรื่องที่คุณเล่าอย่างอบอุ่นและเป็นกันเอง';
}

function approximateEnglishToIndonesian(text: string): string {
  const lower = text.toLowerCase();
  if (lower.includes('how long have you lived')) {
    return 'Lingkungan itu terdengar sangat nyaman! Sudah berapa lama kamu tinggal di sana?';
  }
  if (lower.includes('what is your favorite place near your house')) {
    return 'Terdengar seperti tempat yang nyaman! Apa tempat favorit di dekat rumahmu, seperti taman atau kafe lokal?';
  }
  if (lower.includes('what do you usually do there')) {
    return 'Tempat itu terdengar sangat asyik! Apa yang biasanya kamu lakukan di sana saat akhir pekan?';
  }
  if (lower.includes('what is your presentation topic') || lower.includes('topics are you covering')) {
    return 'Pilihan minuman yang segar! Apa topik presentasi atau materi yang sedang kamu siapkan hari ini?';
  }
  if (lower.includes('when is your presentation')) {
    return 'Topik itu sangat menarik! Kapan presentasimu diadakan, dan apakah persiapanmu sudah lancar?';
  }
  if (lower.includes('how long are you staying at the library')) {
    return 'Semangat belajarnya! Berapa lama kamu berencana belajar di perpustakaan hari ini?';
  }
  if (lower.includes('which dish was your favorite')) {
    return 'Liburan akhir pekan yang seru! Makanan atau jajanan apa yang paling kamu sukai di sana?';
  }
  if (lower.includes('who did you go with')) {
    return 'Cerita akhir pekan yang menyenangkan! Bersama siapa kamu pergi ke sana?';
  }
  if (lower.includes('would you like to visit there again')) {
    return 'Terdengar sangat berkesan! Apakah kamu ingin berkunjung ke sana lagi pada liburan berikutnya?';
  }
  if (lower.includes('hybrid') || lower.includes('remote work')) {
    return 'Poin argumen yang sangat baik. Menurutmu bagaimana aturan kerja jarak jauh atau hibrida sebaiknya diterapkan ke depannya?';
  }
  if (lower.startsWith('i live in bandung with my family')) {
    return 'Saya tinggal di Bandung bersama keluarga saya, dan suasana lingkungan rumah saya sangat nyaman.';
  }
  if (lower.includes('favorite place near my house is the green park')) {
    return 'Tempat favorit di dekat rumah saya adalah taman hijau dan kafe lokal untuk bersantai.';
  }
  if (lower.includes('would like to order an iced coffee') && lower.includes('presentation')) {
    return 'Saya ingin memesan es kopi, lalu setelah ini saya akan belajar atau menyiapkan presentasi.';
  }
  if (lower.includes('went to bandung with my family') && lower.includes('local food')) {
    return 'Akhir pekan lalu saya pergi ke Bandung bersama keluarga dan kami makan kuliner lokal yang lezat.';
  }

  // Empathetic reactions & conversational questions (NEVER dump raw string with "Terjemahan langsung:")
  if (lower.includes('awesome to connect') || lower.includes("what's on your mind") || lower.includes('what is on your mind')) {
    return 'Hai! Senang banget bisa ngobrol sama kamu hari ini! Kita bisa ngobrol santai tentang apa saja yang kamu suka. Ada cerita apa hari ini?';
  }
  if (lower.includes('just getting started today') || lower.includes('since we last met')) {
    return 'Haha, kita baru mulai hari ini! Ceritakan ada kejadian seru apa di duniamu sejak terakhir kita ngobrol?';
  }
  if (lower.includes('building a language app') || lower.includes('language app') || lower.includes('languages are you focusing')) {
    return 'Wah, keren banget! Mengembangkan aplikasi bahasa terdengar sangat menarik. Bahasa apa yang jadi fokus utamamu saat ini?';
  }
  if (lower.includes('juggling both english and japanese') || lower.includes('feat') || lower.includes('exciting feature')) {
    return 'Luar biasa! Menangani bahasa Inggris dan Jepang sekaligus adalah pencapaian hebat. Fitur apa yang paling menarik di aplikasimu?';
  }
  if (lower.includes('bayesian knowledge tracing') || lower.includes('bkt') || lower.includes('personalize')) {
    return 'Keren banget menggunakan algoritma Bayesian Knowledge Tracing (BKT) sebagai otak aplikasi! Bagaimana cara algoritmanya mempersonalisasi pembelajaran murid?';
  }
  if (lower.includes('user data can be tricky') || lower.includes('beta group')) {
    return 'Bisa dipahami! Mengumpulkan data murid di awal memang menantang. Apakah kamu sudah punya rencana uji coba dengan kelompok beta?';
  }
  if (lower.includes('school pilot') || lower.includes('teachers or administrators')) {
    return 'Uji coba pilot di sekolah adalah langkah awal yang luar biasa! Apakah kamu sudah punya kontak guru atau kepala sekolah?';
  }
  if (lower.includes('boom') && lower.includes('there you go') && lower.includes('what else did you do')) {
    return 'Mantap! Nah, itu dia! Struktur kalimatnya sudah pas banget. Ayo lanjutkan semangat itu, apa lagi yang kamu lakukan hari ini?';
  }
  if (lower.includes('boom') && lower.includes('there you go')) {
    return 'Mantap! Nah, itu dia! Tepat sekali!';
  }
  if (lower.includes('exact structure') || lower.includes('keep that energy moving')) {
    return 'Struktur kalimatnya sudah pas! Ayo pertahankan ritme ini, apa lagi yang kamu lakukan hari ini?';
  }
  if (lower.includes('what else did you do')) {
    return 'Apa lagi yang kamu lakukan hari ini?';
  }
  if (lower.includes('?') || lower.includes('what') || lower.includes('how') || lower.includes('why')) {
    return 'Teman bicaramu menanyakan pendapat atau ceritamu lebih lanjut. Silakan jawab dengan santai ya!';
  }
  return 'Teman bicaramu mendengarkan dan menanggapi ceritamu dengan hangat.';
}

function approximateEnglishToThai(text: string): string {
  const lower = text.toLowerCase();
  if (lower.includes('awesome to connect') || lower.includes("what's on your mind") || lower.includes('what is on your mind')) {
    return 'สวัสดีครับ! ดีใจมากที่ได้คุยกันวันนี้ เราคุยกันสบายๆ ได้ทุกเรื่องเลย ตอนนี้กำลังคิดเรื่องอะไรอยู่ครับ?';
  }
  if (lower.includes('boom') && lower.includes('there you go') && lower.includes('what else did you do')) {
    return 'Mantap! Nah, itu dia! Struktur kalimatnya sudah pas banget. Ayo lanjutkan semangat itu, apa lagi yang kamu lakukan hari ini?';
  }
  if (lower.includes('boom') && lower.includes('there you go')) {
    return 'Mantap! Nah, itu dia! Tepat sekali!';
  }
  if (lower.includes('exact structure') || lower.includes('keep that energy moving')) {
    return 'Struktur kalimatnya sudah pas! Ayo pertahankan ritme ini, apa lagi yang kamu lakukan hari ini?';
  }
  if (lower.includes('what else did you do')) {
    return 'Apa lagi yang kamu lakukan hari ini?';
  }
  if (lower.includes('boom') && lower.includes('there you go') && lower.includes('what else did you do')) {
    return 'เยี่ยมมาก! แบบนั้นแหละ โครงสร้างประโยคเป๊ะเลย มาลุยต่อกันเถอะ, วันนี้คุณทำอะไรอีกบ้างครับ/ค่ะ?';
  }
  if (lower.includes('boom') && lower.includes('there you go')) {
    return 'เยี่ยมเลย! แบบนั้นแหละ ถูกต้องที่สุด!';
  }
  if (lower.includes('?') || lower.includes('what') || lower.includes('how') || lower.includes('why')) {
    return 'เพื่อนคู่สนทนากำลังถามความคิดเห็นของคุณอยู่ ตอบกลับได้สบายๆ เลยครับ!';
  }
  return 'เพื่อนคู่สนทนากำลังรับฟังและตอบรับเรื่องราวของคุณอย่างอบอุ่น';
}

const liveTranslationCache = new Map<string, string>();
const liveTranslationListeners = new Set<() => void>();

export function subscribeLiveTranslationUpdates(listener: () => void): () => void {
  liveTranslationListeners.add(listener);
  return () => {
    liveTranslationListeners.delete(listener);
  };
}

function notifyLiveTranslationListeners(): void {
  liveTranslationListeners.forEach((cb) => {
    try {
      cb();
    } catch {
      // Ignore subscriber errors
    }
  });
}

function resolveTranslationCandidateBases(): string[] {
  try {
    if (
      typeof window !== 'undefined' &&
      /^(localhost|127\.0\.0\.1|0\.0\.0\.0)$/i.test(window.location?.hostname || '')
    ) {
      return [''];
    }
    const win = typeof window !== 'undefined' ? (window as any) : null;
    const cfg = win?.FIEZEL_CONFIG?.apiBaseUrl || win?.FIEZEL_CF_CONFIG?.base;
    if (typeof cfg === 'string' && cfg.trim()) {
      return [cfg.trim().replace(/\/+$/, '')];
    }
  } catch {
    // Ignore
  }
  return ['https://api.fiezel.my.id'];
}

const inFlightTranslations = new Map<string, Promise<string>>();

type SharedAnonGate = {
  ready: Set<string>;
  inflight: Map<string, Promise<boolean>>;
  cooldownUntil: Map<string, number>;
};

function getSharedAnonGate(): SharedAnonGate {
  const g = globalThis as unknown as { __fzAnonSessionGate?: SharedAnonGate };
  if (!g.__fzAnonSessionGate) {
    g.__fzAnonSessionGate = {
      ready: new Set<string>(),
      inflight: new Map<string, Promise<boolean>>(),
      cooldownUntil: new Map<string, number>(),
    };
  }
  return g.__fzAnonSessionGate;
}

/**
 * Single-flight, 429-aware `/api/auth/anon` cookie bootstrap shared across
 * translation, live-session/copilot, and Braincore sync so concurrent calls
 * never hammer Cloudflare rate limits.
 */
export async function ensureSharedAnonSession(base: string, force = false): Promise<boolean> {
  const cleanBase = String(base || '').replace(/\/+$/, '');
  const key = cleanBase || '__same_origin__';
  const gate = getSharedAnonGate();
  if (!force && gate.ready.has(key)) return true;
  if (!force) {
    const blockedUntil = gate.cooldownUntil.get(key) || 0;
    if (blockedUntil > Date.now()) return false;
    const inflight = gate.inflight.get(key);
    if (inflight) return inflight;
  }
  const p = (async (): Promise<boolean> => {
    try {
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const tid = controller ? setTimeout(() => controller.abort(), 4500) : null;
      const res = await fetch(`${cleanBase}/api/auth/anon`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
        credentials: 'include',
        mode: 'cors',
        ...(controller ? { signal: controller.signal } : {}),
      });
      if (tid) clearTimeout(tid);
      if (res.ok || res.status === 409) {
        gate.ready.add(key);
        gate.cooldownUntil.delete(key);
        return true;
      }
      if (res.status === 429) {
        gate.cooldownUntil.set(key, Date.now() + 60_000);
      }
      return false;
    } catch {
      gate.cooldownUntil.set(key, Date.now() + 10_000);
      return false;
    } finally {
      gate.inflight.delete(key);
    }
  })();
  gate.inflight.set(key, p);
  return p;
}

export function looksAlreadyIndonesian(text: string): boolean {
  const clean = String(text || '').trim();
  if (!clean) return false;
  const hasIdWords =
    /\b(adalah|sedangkan|gunakan|perhatikan|bagaimana|kenapa|kapan|jelaskan|bedanya|kalau|dipakai|kalimat|artinya|contoh|jangan|ketika|tolong|aku|bingung|santai|banget|bareng|akhirnya|ketemu|bahas|pelan-pelan|sampai|kebayang|materi|halaman|bagian|mulai|pejuang|sensei|kamu|saya|kita|hari\s+ini|atau|mau|sudah|belum|bikin)\b/i.test(
      clean
    );
  const hasEnWords =
    /\b(what|where|when|would|should|could|have|been|going|your|you'll|you're|this|that|with|from|they|their|which|there)\b/i.test(
      clean
    );
  return hasIdWords && !hasEnWords;
}

export function peekCachedLiveTranslation(text: string, targetLocale: string): string {
  const clean = stripEmojisAndEmotWords(text || '').trim();
  if (!clean) return '';
  const loc = String(targetLocale || 'id').toLowerCase();
  if (loc === 'id' && looksAlreadyIndonesian(clean)) return clean;
  if (loc === 'th' && /[\u0E00-\u0E7F]{3,}/.test(clean)) return clean;
  if (loc === 'km' && /[\u1780-\u17FF]{3,}/.test(clean)) return clean;
  if (loc === 'ru' && /[\u0400-\u04FF]{3,}/.test(clean)) return clean;
  if (loc === 'ja' && /[\u3040-\u30FF]{3,}/.test(clean)) return clean;

  const lower = clean.toLowerCase();
  for (const item of KNOWN_UTTERANCE_TRANSLATIONS) {
    const m = item.match.toLowerCase();
    if (lower === m || (lower.startsWith(m) && Math.abs(lower.length - m.length) <= 12)) {
      if (loc === 'id') return sanitizeTranslationOutput(item.translationId, 'id');
      if (loc === 'th') return sanitizeTranslationOutput(item.translationTh, 'th');
    }
  }

  const cacheKey = `${loc}:${clean}`;
  const mem = liveTranslationCache.get(cacheKey);
  if (mem) {
    const cleanMem = sanitizeTranslationOutput(mem, loc);
    if (cleanMem) return cleanMem;
  }
  try {
    if (typeof localStorage !== 'undefined') {
      const stored = localStorage.getItem(`fz_trans_${cacheKey}`);
      if (stored) {
        const cleanStored = sanitizeTranslationOutput(stored, loc);
        if (cleanStored) {
          liveTranslationCache.set(cacheKey, cleanStored);
          return cleanStored;
        }
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return '';
}

function storeResolvedTranslation(cacheKey: string, translated: string): void {
  liveTranslationCache.set(cacheKey, translated);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(`fz_trans_${cacheKey}`, translated);
    }
  } catch {
    // Ignore storage quota errors
  }
  notifyLiveTranslationListeners();
}

export function cacheLiveTranslation(text: string, targetLocale: string, translated: string): void {
  const clean = stripEmojisAndEmotWords(text || '').trim();
  const loc = String(targetLocale || 'id').toLowerCase();
  const cleanTrans = sanitizeTranslationOutput(translated, loc);
  if (!clean || !cleanTrans) return;
  const cacheKey = `${loc}:${clean}`;
  if (liveTranslationCache.get(cacheKey) === cleanTrans) return;
  storeResolvedTranslation(cacheKey, cleanTrans);
}

/**
 * Fetches high-fidelity, natural translations in real-time with a sub-200ms Hedged Dual-Lane Engine:
 * - Fast Lane (~120-250ms direct neural NMT) resolves immediately so subtitles NEVER stall on "Sedang memuat terjemahan..."
 * - Idiom-Polish Lane (FIEZEL Worker `/api/voice/translate` Gemini multi-key pool) runs concurrently and upgrades
 *   colloquial idioms seamlessly in cache + triggers reactive listener notification.
 */
let _workerTranslateCooldownUntil = 0;

export async function fetchLiveTranslation(
  text: string,
  targetLocale: string
): Promise<string> {
  const clean = (text || '').trim();
  if (!clean) return '';
  const loc = String(targetLocale || 'id').toLowerCase();
  if (loc === 'id' && looksAlreadyIndonesian(clean)) {
    return clean;
  }
  if (loc === 'th' && /[\u0E00-\u0E7F]{3,}/.test(clean)) {
    return clean;
  }
  if (loc === 'km' && /[\u1780-\u17FF]{3,}/.test(clean)) {
    return clean;
  }
  if (loc === 'ru' && /[\u0400-\u04FF]{3,}/.test(clean)) {
    return clean;
  }
  if (loc === 'ja' && /[\u3040-\u30FF]{3,}/.test(clean)) {
    return clean;
  }

  const instantKnownOrCached = peekCachedLiveTranslation(clean, loc);
  if (instantKnownOrCached) {
    return instantKnownOrCached;
  }

  const cacheKey = `${loc}:${clean}`;
  const existingPromise = inFlightTranslations.get(cacheKey);
  if (existingPromise) {
    return existingPromise;
  }

  const detectedSourceLang = /[\u3040-\u30ff]/.test(clean)
    ? 'ja'
    : /[\u3400-\u4dbf\u4e00-\u9fff]/.test(clean)
      ? 'zh-CN'
      : 'en';

  const fetchWorkerLane = async (): Promise<string> => {
    if (Date.now() < _workerTranslateCooldownUntil) return '';
    for (const apiBase of resolveTranslationCandidateBases()) {
      const cleanBase = String(apiBase || '').replace(/\/$/, '');
      await ensureSharedAnonSession(cleanBase);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3200);
      try {
        const res = await fetch(`${cleanBase}/api/voice/translate`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            text: clean,
            targetLocale: loc,
            sourceLang: detectedSourceLang,
          }),
          credentials: 'include',
          mode: 'cors',
          signal: controller.signal,
        });
        clearTimeout(timer);
        if (!res.ok) {
          if (res.status === 429 || res.status === 503) {
            _workerTranslateCooldownUntil = Date.now() + 45000;
            return '';
          }
        } else {
          const data = await res.json().catch(() => null);
          const rawTranslated =
            typeof data?.translatedText === 'string'
              ? data.translatedText.trim()
              : typeof data?.translation === 'string'
                ? data.translation.trim()
                : '';
          const translated = sanitizeTranslationOutput(rawTranslated, loc);
          if (translated) {
            return translated;
          }
        }
      } catch {
        clearTimeout(timer);
      }
    }
    return '';
  };

  const fetchFastDirectLane = async (): Promise<string> => {
    try {
      const directUrl = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(detectedSourceLang)}&tl=${encodeURIComponent(loc)}&dt=t&q=${encodeURIComponent(clean)}`;
      const ctrl = new AbortController();
      const tid = setTimeout(() => ctrl.abort(), 2200);
      const res = await fetch(directUrl, { signal: ctrl.signal });
      clearTimeout(tid);
      if (res.ok) {
        const gtxData = await res.json();
        if (Array.isArray(gtxData) && Array.isArray(gtxData[0])) {
          const directTrans = gtxData[0]
            .map((item: any) => (item && item[0] ? item[0] : ''))
            .join('')
            .trim();
          const cleaned = sanitizeTranslationOutput(directTrans, loc);
          if (cleaned) {
            return cleaned;
          }
        }
      }
    } catch {
      // Ignore direct lane failure
    }
    return '';
  };

  const task = (async (): Promise<string> => {
    const fastPromise = fetchFastDirectLane();
    const workerPromise = fetchWorkerLane();

    // Return the first non-empty valid translation immediately (~150ms via fastPromise),
    // and if workerPromise later yields a richer idiomatic Gemini translation, smoothly upgrade cache & listeners.
    let resolvedFirst = '';
    let fastDone = false;
    let workerDone = false;

    return await new Promise<string>((resolve) => {
      const maybeFinishEmpty = () => {
        if (fastDone && workerDone && !resolvedFirst) {
          resolve('');
        }
      };

      workerPromise
        .then((workerVal) => {
          workerDone = true;
          if (workerVal) {
            const prev = liveTranslationCache.get(cacheKey) || '';
            if (!resolvedFirst) {
              resolvedFirst = workerVal;
              storeResolvedTranslation(cacheKey, workerVal);
              resolve(workerVal);
            } else if (workerVal !== prev) {
              storeResolvedTranslation(cacheKey, workerVal);
            }
          } else {
            maybeFinishEmpty();
          }
        })
        .catch(() => {
          workerDone = true;
          maybeFinishEmpty();
        });

      fastPromise
        .then((fastVal) => {
          fastDone = true;
          if (fastVal && !resolvedFirst) {
            resolvedFirst = fastVal;
            storeResolvedTranslation(cacheKey, fastVal);
            resolve(fastVal);
          } else {
            maybeFinishEmpty();
          }
        })
        .catch(() => {
          fastDone = true;
          maybeFinishEmpty();
        });
    });
  })();

  inFlightTranslations.set(cacheKey, task);
  try {
    return await task;
  } finally {
    inFlightTranslations.delete(cacheKey);
  }
}

function sanitizeTranslationOutput(text: string, targetLocale?: string): string {
  if (!text) return '';
  const loc = String(targetLocale || '').toLowerCase();
  // NEVER strip CJK if the learner is studying or viewing Japanese/Chinese!
  if (loc === 'ja' || loc === 'zh' || loc === 'ko') {
    return text.trim();
  }
  // Reject immediately if the input is purely untranslated CJK with fewer than 2 non-CJK letters
  const nonCjkLettersBefore = (text.match(/[A-Za-zÀ-ÖØ-öø-ÿ\u0E00-\u0E7F]/g) || []).length;
  if (nonCjkLettersBefore < 2) {
    return '';
  }
  // If translation contains raw Hanzi or Kanji embedded inside quotes or parens, convert or strip them
  const cleaned = text
    .replace(/["'“”‘’「『]([^"'“”‘’」』]*[\u4e00-\u9fff\u3040-\u30ff][^"'“”‘’」』]*)["'“”‘’」』]/g, (_match, inner) => {
      if (/[\u4e00-\u9fff]/.test(inner)) {
        const py = toPhoneticPinyin(inner);
        return py ? `"${py}"` : '';
      }
      const ro = toPhoneticRomaji(inner);
      return ro ? `"${ro}"` : '';
    })
    .replace(/[\u3400-\u4dbf\u4e00-\u9fff\u3040-\u30ff]+/g, '')
    .replace(/\(\s*\)|（\s*）|\[\s*\]|\{\s*\}/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  // Final guard: never return punctuation-only "morse code" strings like ", ! , : "! ", !"
  const nonCjkLettersAfter = (cleaned.match(/[A-Za-zÀ-ÖØ-öø-ÿ\u0E00-\u0E7F]/g) || []).length;
  if (nonCjkLettersAfter < 3) {
    return '';
  }
  return cleaned;
}

function approximateMandarinToIndonesian(text: string): string {
  const quoteMatch = text.match(/[“"「『]([^”"」』]+)[”"」』]/u);
  if (
    quoteMatch &&
    (text.includes('这么说') ||
      text.includes('应该说') ||
      text.includes('跟我') ||
      text.includes('重新说') ||
      text.includes('再说一遍') ||
      text.includes('读一遍') ||
      text.includes('死板'))
  ) {
    const pyQuote = toPhoneticPinyin(quoteMatch[1]);
    return `Jangan bicara terlalu kaku! Kalau mau terdengar alami, ucapkan begini: "${pyQuote}". Ayo ikuti dan ulangi sekali lagi bersamaku!`;
  }
  if (text.includes('你好') && (text.includes('小糯米') || text.includes('练习中文') || text.includes('聊点儿什么'))) {
    return 'Halo! Aku Xiao Mochi. Senang sekali bisa berlatih bahasa Mandarin bersamamu! Hari ini kamu ingin mengobrol apa?';
  }
  if (text.includes('今天') && (text.includes('聊什么') || text.includes('聊点儿什么'))) {
    return 'Hari ini kamu ingin mengobrol tentang topik apa?';
  }
  if (text.includes('等一下') || text.includes('注意一下') || text.includes('声调')) {
    return 'Tunggu sebentar, perhatikan nada pengucapanmu ya! Coba ulangi dengan nada yang tepat.';
  }
  if (text.includes('你说得') || text.includes('很棒') || text.includes('很好')) {
    return 'Bagus sekali! Pengucapan dan kalimatmu barusan terdengar sangat alami!';
  }
  if (text.includes('想吃') || text.includes('想喝') || text.includes('咖啡') || text.includes('菜')) {
    return 'Kedengarannya lezat! Kamu ingin makan atau minum apa hari ini?';
  }
  if (text.includes('在') && (text.includes('哪儿') || text.includes('哪里'))) {
    return 'Di mana lokasinya atau tempat yang biasa kamu tuju?';
  }
  if (text.includes('做') && text.includes('什么')) {
    return 'Apa yang sedang atau biasanya kamu lakukan?';
  }
  if (text.includes('为什么')) {
    return 'Kenapa bisa begitu? Apa alasannya?';
  }
  if (text.includes('怎么样') || text.includes('好吗') || text.includes('吗') || text.includes('呢') || text.includes('？') || text.includes('?')) {
    return 'Xiao Mochi menanyakan ceritamu lebih lanjut. Silakan jawab santai ya!';
  }
  return 'Xiao Mochi menanggapi dan mendengarkan ceritamu dengan hangat.';
}

function approximateMandarinToThai(text: string): string {
  if (text.includes('你好') && (text.includes('小糯米') || text.includes('练习中文') || text.includes('聊点儿什么'))) {
    return 'สวัสดีครับ! ผมคือเสี่ยวโนโมจิ ดีใจมากที่ได้ฝึกภาษาจีนด้วยกัน วันนี้อยากคุยเรื่องอะไรดีครับ?';
  }
  if (text.includes('等一下') || text.includes('注意一下') || text.includes('声调')) {
    return 'เดี๋ยวก่อนนะ ระวังเสียงวรรณยุกต์ตรงนี้นิดนึง ลองออกเสียงตามให้ชัดเจนนะครับ!';
  }
  if (text.includes('怎么样') || text.includes('好吗') || text.includes('吗') || text.includes('呢') || text.includes('？') || text.includes('?')) {
    return 'เสี่ยวโนโมจิกำลังถามความคิดเห็นของคุณอยู่ ตอบกลับได้สบายๆ เลยครับ!';
  }
  return 'เสี่ยวโนโมจิตอบรับเรื่องที่คุณเล่าอย่างอบอุ่น';
}

export function translateAndPhoneticizeLiveText(
  rawText: string,
  targetLang: 'en' | 'ja' | 'zh',
  explicitTranslationId?: string,
  explicitTranslationTh?: string,
  explicitPronunciation?: string,
  options?: { syncOnly?: boolean; locale?: string; forceFetch?: boolean }
): LiveTranslationResult {
  const clean = stripEmojisAndEmotWords(rawText || '').trim();
  if (!clean) {
    return {
      text: '',
      pronunciation: '',
      translationId: '',
      translationTh: '',
      furiganaHtml: '',
    };
  }

  let activeLocale = (options?.locale || '').toLowerCase();
  if (!activeLocale && typeof window !== 'undefined') {
    try {
      const qs = new URLSearchParams(window.location.search || '');
      activeLocale = (
        qs.get('locale') ||
        qs.get('lang') ||
        localStorage.getItem('fz_ui_lang') ||
        'id'
      ).toLowerCase();
    } catch {
      activeLocale = 'id';
    }
  }
  if (!['id', 'th', 'ja', 'zh'].includes(activeLocale)) {
    activeLocale = 'id';
  }

  const unifiedPron = (fallback?: string): string => {
    const hasCjk = /[\u3040-\u30ff\u4e00-\u9faf]/.test(clean);
    if (!hasCjk && looksAlreadyIndonesian(clean)) {
      return '';
    }
    if (targetLang === 'ja') {
      if (!hasCjk) return '';
      const det = toPhoneticRomaji(clean).replace(/[\u3040-\u30ff\u4e00-\u9faf]/g, '').trim();
      return det || fallback || explicitPronunciation || '';
    }
    if (targetLang === 'zh') {
      const det = toPhoneticPinyin(clean).replace(/[\u4e00-\u9fff]/g, '').trim();
      return det || fallback || explicitPronunciation || '';
    }
    const raw = (explicitPronunciation || '').trim();
    const sameAsEnglish =
      raw.toLowerCase().replace(/[^a-z0-9]/g, '') ===
      clean.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (activeLocale !== 'id') {
      return raw && !sameAsEnglish ? raw : '';
    }
    return raw && !sameAsEnglish ? raw : approximateEnglishPhoneticId(clean);
  };

  const lower = clean.toLowerCase();
  for (const item of KNOWN_UTTERANCE_TRANSLATIONS) {
    const m = item.match.toLowerCase();
    // Strict match: exact equality or starting with prefix and close in total length
    if (lower === m || (lower.startsWith(m) && Math.abs(lower.length - m.length) <= 12)) {
      const furiganaHtml = targetLang === 'ja' ? renderFuriganaHtml(clean) : targetLang === 'zh' ? renderMandarinRubyHtml(clean) : undefined;
      const cachedLoc = liveTranslationCache.get(`${activeLocale}:${clean}`);
      if (
        !options?.syncOnly &&
        (activeLocale === 'ja' || activeLocale === 'zh') &&
        !cachedLoc
      ) {
        void fetchLiveTranslation(clean, activeLocale).catch(() => {});
      }
      return {
        text: clean,
        pronunciation: unifiedPron(item.pronunciation),
        translationId: sanitizeTranslationOutput(explicitTranslationId || item.translationId, 'id'),
        translationTh: sanitizeTranslationOutput(explicitTranslationTh || item.translationTh, 'th'),
        translationJa: activeLocale === 'ja' ? cachedLoc || '' : undefined,
        translationZh: activeLocale === 'zh' ? cachedLoc || '' : undefined,
        furiganaHtml,
      };
    }
  }

  const isAlreadyId = looksAlreadyIndonesian(clean);
  const isCompleteSentence =
    !options?.syncOnly &&
    clean.length <= 260 &&
    ((options?.forceFetch && clean.length >= 3) ||
      (clean.length >= 10 && /[.?!。？！]$/.test(clean)));

  // Trigger non-blocking background translation hydration ONLY on completed/settled sentences
  const cachedId = liveTranslationCache.get(`id:${clean}`);
  const cachedTh = liveTranslationCache.get(`th:${clean}`);
  const cachedJa = liveTranslationCache.get(`ja:${clean}`);
  const cachedZh = liveTranslationCache.get(`zh:${clean}`);
  const cachedLoc = liveTranslationCache.get(`${activeLocale}:${clean}`);
  const cachedEn = liveTranslationCache.get(`en:${clean}`);
  if (typeof window !== 'undefined' && isCompleteSentence) {
    if (activeLocale === 'th') {
      if (!cachedTh && !explicitTranslationTh && !/[\u0E00-\u0E7F]{3,}/.test(clean)) {
        void fetchLiveTranslation(clean, 'th').catch(() => {});
      }
    } else if (activeLocale === 'ja') {
      if (!cachedJa && !/[\u3040-\u30ff]/.test(clean)) {
        void fetchLiveTranslation(clean, 'ja').catch(() => {});
      }
    } else if (activeLocale === 'zh') {
      if (!cachedZh && !/[\u4e00-\u9fff]/.test(clean)) {
        void fetchLiveTranslation(clean, 'zh').catch(() => {});
      }
    } else if (activeLocale === 'id') {
      if (!cachedId && !explicitTranslationId && !isAlreadyId) {
        void fetchLiveTranslation(clean, 'id').catch(() => {});
      }
    } else {
      const sameTarget = activeLocale === targetLang;
      if (!cachedLoc && !sameTarget) {
        void fetchLiveTranslation(clean, activeLocale).catch(() => {});
      }
    }
  }

  const resolvedLocTrans =
    cachedLoc ? sanitizeTranslationOutput(cachedLoc, activeLocale) : undefined;
  const resolvedEnTrans =
    activeLocale === 'en' ? resolvedLocTrans : (cachedEn ? sanitizeTranslationOutput(cachedEn, 'en') : undefined);

  if (targetLang === 'zh') {
    const idTrans = explicitTranslationId || cachedId || (isAlreadyId ? clean : approximateMandarinToIndonesian(clean));
    const thTrans = explicitTranslationTh || cachedTh || approximateMandarinToThai(clean);
    const furiganaHtml = renderMandarinRubyHtml(clean);
    return {
      text: clean,
      pronunciation: unifiedPron(),
      translationId: sanitizeTranslationOutput(idTrans, 'id'),
      translationTh: sanitizeTranslationOutput(thTrans, 'th'),
      translationJa: cachedJa ? sanitizeTranslationOutput(cachedJa, 'ja') : undefined,
      translationZh: clean,
      translationEn: resolvedEnTrans,
      translationLocale: resolvedLocTrans,
      furiganaHtml,
    };
  }

  if (targetLang === 'ja') {
    const idTrans = explicitTranslationId || cachedId || (isAlreadyId ? clean : approximateJapaneseToIndonesian(clean));
    const thTrans = explicitTranslationTh || cachedTh || approximateJapaneseToThai(clean);
    const furiganaHtml = renderFuriganaHtml(clean);
    return {
      text: clean,
      pronunciation: unifiedPron(),
      translationId: sanitizeTranslationOutput(idTrans, 'id'),
      translationTh: sanitizeTranslationOutput(thTrans, 'th'),
      translationJa: clean,
      translationZh: cachedZh ? sanitizeTranslationOutput(cachedZh, 'zh') : undefined,
      translationEn: resolvedEnTrans,
      translationLocale: resolvedLocTrans,
      furiganaHtml,
    };
  }

  const idTrans = explicitTranslationId || cachedId || (isAlreadyId ? clean : approximateEnglishToIndonesian(clean));
  const thTrans = explicitTranslationTh || cachedTh || approximateEnglishToThai(clean);

  return {
    text: clean,
    pronunciation: unifiedPron(),
    translationId: sanitizeTranslationOutput(idTrans, 'id'),
    translationTh: sanitizeTranslationOutput(thTrans, 'th'),
    translationJa: cachedJa ? sanitizeTranslationOutput(cachedJa, 'ja') : undefined,
    translationZh: cachedZh ? sanitizeTranslationOutput(cachedZh, 'zh') : undefined,
    translationEn: resolvedEnTrans,
    translationLocale: resolvedLocTrans,
  };
}

/**
 * Extracts contextual details from the student's previous answer(s) so that
 * real-time answer suggestions weave in the student's actual conversation context!
 */
export function extractUserConversationContext(
  lastUserText?: string,
  history?: Array<{ speaker: 'ai' | 'user'; text: string }>
): ExtractedUserContext {
  const combinedUserText = [
    ...(history || []).filter((h) => h.speaker === 'user').map((h) => h.text),
    lastUserText || '',
  ]
    .join(' ')
    .trim();
  const lower = combinedUserText.toLowerCase();

  // 1. Detect City
  let city = 'Jakarta';
  const cityMatches: Array<[RegExp, string]> = [
    [/\bbandung\b/i, 'Bandung'],
    [/\bjakarta\b/i, 'Jakarta'],
    [/\bsurabaya\b/i, 'Surabaya'],
    [/\byogyakarta\b|\bjogja\b/i, 'Yogyakarta'],
    [/\bbali\b|\bdenpasar\b/i, 'Bali'],
    [/\bmedan\b/i, 'Medan'],
    [/\bsemarang\b/i, 'Semarang'],
    [/\bmalang\b/i, 'Malang'],
    [/\bbogor\b/i, 'Bogor'],
    [/\btokyo\b/i, 'Tokyo'],
    [/\bosaka\b/i, 'Osaka'],
    [/\bkyoto\b/i, 'Kyoto'],
    [/\bbangkok\b/i, 'Bangkok'],
  ];
  for (const [rgx, name] of cityMatches) {
    if (rgx.test(combinedUserText)) {
      city = name;
      break;
    }
  }

  // 2. Detect Companion
  let companion = 'my family';
  let companionId = 'keluarga saya';
  if (/\bparents and my brother\b/i.test(lower)) {
    companion = 'my parents and my brother';
    companionId = 'orang tua dan kakak saya';
  } else if (/\bbrother\b/i.test(lower)) {
    companion = 'my brother';
    companionId = 'kakak saya';
  } else if (/\bsister\b/i.test(lower)) {
    companion = 'my sister';
    companionId = 'saudara perempuan saya';
  } else if (/\bparents\b/i.test(lower)) {
    companion = 'my parents';
    companionId = 'orang tua saya';
  } else if (/\bfriend\b|\bfriends\b/i.test(lower)) {
    companion = 'my best friend';
    companionId = 'sahabat saya';
  } else if (/\bteam\b|\bcolleagues\b/i.test(lower)) {
    companion = 'my team';
    companionId = 'tim saya';
  }

  // 3. Detect Favorite Place near house
  let favoritePlace = 'the green park';
  let favoritePlaceId = 'taman hijau';
  if (/\bcafe\b|\bcoffee shop\b/i.test(lower)) {
    favoritePlace = 'the cozy local cafe';
    favoritePlaceId = 'kafe lokal yang nyaman';
  } else if (/\bmarket\b/i.test(lower)) {
    favoritePlace = 'the traditional night market';
    favoritePlaceId = 'pasar malam tradisional';
  } else if (/\blibrary\b/i.test(lower)) {
    favoritePlace = 'the city library';
    favoritePlaceId = 'perpustakaan kota';
  }

  // 4. Detect Drink Order
  let drinkOrder = 'an iced latte';
  let drinkOrderId = 'es kopi susu (iced latte)';
  if (/\bhot coffee\b/i.test(lower)) {
    drinkOrder = 'a hot coffee';
    drinkOrderId = 'kopi hangat';
  } else if (/\bmatcha\b/i.test(lower)) {
    drinkOrder = 'an iced matcha latte';
    drinkOrderId = 'es matcha latte';
  } else if (/\btea\b/i.test(lower)) {
    drinkOrder = 'a warm lemon tea';
    drinkOrderId = 'teh lemon hangat';
  }

  // 5. Detect Plan after coffee
  let afterPlan = 'prepare our presentation';
  let afterPlanId = 'menyiapkan presentasi kami';
  if (/\blibrary\b|\bstudying\b/i.test(lower)) {
    afterPlan = 'study at the library';
    afterPlanId = 'belajar di perpustakaan';
  }

  // 6. Detect Study/Presentation Topic
  let studyTopic = 'digital marketing';
  let studyTopicId = 'pemasaran digital';
  if (/\bgreen technology\b|\bclean energy\b/i.test(lower)) {
    studyTopic = 'green technology and clean energy';
    studyTopicId = 'teknologi hijau dan energi bersih';
  } else if (/\benglish\b|\bgrammar\b/i.test(lower)) {
    studyTopic = 'English conversation and grammar';
    studyTopicId = 'percakapan dan tata bahasa Inggris';
  }

  // 7. Detect Trip Place & Food
  const tripPlace = /\bbandung\b/i.test(lower)
    ? 'Bandung'
    : /\byogyakarta\b|\bjogja\b/i.test(lower)
      ? 'Yogyakarta'
      : /\bbali\b/i.test(lower)
        ? 'Bali'
        : city === 'Jakarta'
          ? 'Bandung'
          : city;

  let foodItem = 'satay and warm fried rice';
  let foodItemId = 'sate dan nasi goreng hangat';
  if (/\bnoodles\b/i.test(lower)) {
    foodItem = 'spicy local noodles';
    foodItemId = 'mie lokal pedas';
  }

  return {
    city,
    companion,
    companionId,
    favoritePlace,
    favoritePlaceId,
    drinkOrder,
    drinkOrderId,
    afterPlan,
    afterPlanId,
    studyTopic,
    studyTopicId,
    tripPlace,
    foodItem,
    foodItemId,
  };
}

/**
 * Generates contextual multi-turn AI responses so the AI partner dynamically responds to what
 * the student actually said and advances the conversation to a fresh follow-up question.
 */
export function generateDynamicContextualAiReply(params: {
  userText: string;
  lastAiQuestionText?: string;
  scenarioId: string;
  targetLang: 'en' | 'ja' | 'zh';
  history?: Array<{ speaker: 'ai' | 'user'; text: string }>;
}): {
  aiReply: string;
  aiReplyTranslationId: string;
  aiReplyTranslationTh: string;
} {
  const uLower = (params.userText || '').toLowerCase();
  const prevAiLower = (params.lastAiQuestionText || '').toLowerCase();
  const ctx = extractUserConversationContext(params.userText, params.history);

  if (params.targetLang === 'zh') {
    if (/(你好|早上好|晚上好|很高兴|最近怎么样)/u.test(params.userText)) {
      return {
        aiReply: '你好呀！今天能和你练习中文我也很开心！你平时最常在什么时候练习说汉语呢？',
        aiReplyTranslationId: 'Halo! Aku juga senang sekali bisa latihan Mandarin bersamamu hari ini! Biasanya kamu paling sering latihan bicara bahasa Mandarin kapan?',
        aiReplyTranslationTh: 'สวัสดีค่ะ! ดีใจมากที่ได้ฝึกภาษาจีนด้วยกันวันนี้ ปกติคุณฝึกพูดภาษาจีนตอนไหนบ่อยที่สุดคะ?',
      };
    }
    if (/(咖啡|奶茶|茶|点|喝|吃|菜|饭|水果|好吃)/u.test(params.userText) || params.scenarioId.includes('cafe')) {
      return {
        aiReply: '听起来真不错！你点的这个我也很喜欢。顺便问一下，你最喜欢的中国菜或者饮料是什么？',
        aiReplyTranslationId: 'Terdengar enak sekali! Yang kamu pesan itu aku juga suka banget. Ngomong-ngomong, makanan atau minuman Tiongkok favoritmu apa?',
        aiReplyTranslationTh: 'ฟังดูน่าอร่อยมากเลยค่ะ! เมนูนี้ฉันก็ชอบเหมือนกัน ว่าแต่อาหารจีนหรือเครื่องดื่มที่คุณชอบที่สุดคืออะไรคะ?',
      };
    }
    if (/(学习|汉语|中文|在家|房间|练习|难|容易|文法|语法|词)/u.test(params.userText)) {
      return {
        aiReply: '太棒了！你每天都坚持练习，进步一定很快！记得地点“在家里”要放在动词“学习”前面哦。你今天还想练习什么句子？',
        aiReplyTranslationId: 'Hebat! Kamu rajin latihan setiap hari, pasti cepat berkembang! Ingat keterangan tempat "di rumah (zài jiālǐ)" diletakkan sebelum kata kerja ya. Hari ini kamu ingin latihan kalimat apa lagi?',
        aiReplyTranslationTh: 'ยอดเยี่ยมมากค่ะ! ขยันฝึกทุกวันแบบนี้เก่งขึ้นเร็วแน่นอน จำไว้ว่าคำบอกสถานที่วางหน้ากริยานะคะ วันนี้อยากฝึกประโยคแบบไหนต่อดีคะ?',
      };
    }
    if (/(喜欢|爱好|电影|音乐|看|听|运动|旅游|朋友)/u.test(params.userText)) {
      return {
        aiReply: '哇，这个爱好很有意思！你周末的时候通常和朋友一起去，还是自己一个人呢？',
        aiReplyTranslationId: 'Wah, hobi itu menarik sekali! Saat akhir pekan biasanya kamu pergi bersama teman, atau sendirian?',
        aiReplyTranslationTh: 'ว้าว งานอดิเรกนี้น่าสนใจมากเลยค่ะ! ช่วงสุดสัปดาห์ปกติไปกับเพื่อนหรือไปคนเดียวคะ?',
      };
    }
    return {
      aiReply: '你说得很清楚！继续用简单的中文说说看，你每天怎么安排学习和休息时间？',
      aiReplyTranslationId: 'Kamu mengatakannya dengan jelas! Coba lanjutkan cerita pakai bahasa Mandarin sederhana, bagaimana kamu mengatur waktu belajar dan istirahat setiap hari?',
      aiReplyTranslationTh: 'คุณพูดได้ชัดเจนมากเลยค่ะ! ลองเล่าต่อเป็นภาษาจีนง่ายๆ ดูไหมคะว่าทุกวันแบ่งเวลาเรียนกับเวลาพักผ่อนยังไงบ้าง?',
    };
  }

  if (params.targetLang === 'ja') {
    if (params.scenarioId.includes('free')) {
      // 1. Greetings & Well-being
      if (
        /(こんにちは|おはよう|こんばんは|はじめまして|元気|調子|久しぶり|お疲れ)/u.test(params.userText) ||
        /\b(konnichiwa|ohayou|ohayo|konbanwa|genki|hajimemashite)\b/i.test(uLower)
      ) {
        return {
          aiReply: 'こんにちは！すごく元気ですよ！今日はお話しできてとっても嬉しいです。今日はどんな一日でしたか？',
          aiReplyTranslationId: 'Halo! Kabarku sangat baik! Hari ini aku senang sekali bisa mengobrol denganmu. Hari ini harimu bagaimana?',
          aiReplyTranslationTh: 'สวัสดีค่ะ! สบายดีมากเลยค่ะ ดีใจที่ได้คุยกันวันนี้นะคะ วันนี้เป็นอย่างไรบ้างคะ?',
        };
      }
      // 2. Food & Drinks
      if (
        /(食べ|飲む|料理|ご飯|ラーメン|寿司|肉|魚|甘い|ケーキ|カフェ|お茶|美味しい|うまい|おいしい)/u.test(params.userText) ||
        /\b(taberu|nomu|ramen|sushi|oishii|keki|kohi|koohii|cake)\b/i.test(uLower)
      ) {
        return {
          aiReply: 'わあ、すごく美味しそう！聞いてるだけでお腹がすいてきちゃいました！最近食べたもので、一番おすすめは何ですか？',
          aiReplyTranslationId: 'Wah, terdengar lezat sekali! Mendengarnya saja bikin perutku jadi lapar nih! Makanan apa yang paling kamu sukai akhir-akhir ini?',
          aiReplyTranslationTh: 'ว้าว ฟังดูน่าอร่อยมากเลยค่ะ! แค่ฟังก็เริ่มหิวแล้ว เมนูที่ชอบที่สุดช่วงนี้คืออะไรคะ?',
        };
      }
      // 3. Hobbies, Anime, Music, Travel, Games
      if (
        /(アニメ|漫画|映画|音楽|歌|ゲーム|旅行|散歩|写真|本|読書|スポーツ|趣味|好き)/u.test(params.userText) ||
        /\b(anime|manga|eiga|ongaku|geemu|game|ryokou|shumi|suki)\b/i.test(uLower)
      ) {
        return {
          aiReply: 'あはは、それめっちゃいいね！私もそういうの大好きだよ！一番おすすめの作品や、楽しかった場所はある？',
          aiReplyTranslationId: 'Haha, seru banget itu! Aku juga suka hal-hal seperti itu! Ada karya favorit atau tempat seru yang paling kamu rekomendasikan?',
          aiReplyTranslationTh: 'ฮ่าๆ ยอดเยี่ยมเลยค่ะ! ฉันก็ชอบอะไรแบบนี้เหมือนกัน มีเรื่องที่ชอบหรือสถานที่แนะนำไหมคะ?',
        };
      }
      // 4. Weather, Places, Weekend Plans
      if (
        /(天気|晴れ|雨|暑い|寒い|週末|休み|出かけ|どこ|日本|東京|京都)/u.test(params.userText) ||
        /\b(tenki|ame|hare|atsui|samui|shuumatsu|nihon|tokyo)\b/i.test(uLower)
      ) {
        return {
          aiReply: 'そうなんだ！そっちの天気や季節の雰囲気、すごく気になります！休みの日はいつもどんなふうに過ごすのが好き？',
          aiReplyTranslationId: 'Begitu ya! Aku penasaran dengan suasana cuaca di tempatmu! Kalau hari libur biasanya kamu paling suka menghabiskan waktu dengan cara bagaimana?',
          aiReplyTranslationTh: 'อย่างนั้นเหรอคะ! น่าสนใจมากเลย วันหยุดปกติชอบใช้เวลาทำอะไรมากที่สุดเหรอคะ?',
        };
      }
      // 5. Work, Study, Busy, Tired
      if (
        /(仕事|勉強|学校|忙しい|疲れ|大変|がんば|残業|テスト)/u.test(params.userText) ||
        /\b(shigoto|benkyou|benkyo|gakkou|isogashii|tsukareta)\b/i.test(uLower)
      ) {
        return {
          aiReply: '今日もお疲れ様です！毎日本当によく頑張っていますね。息抜きに何か好きなことはできましたか？',
          aiReplyTranslationId: 'Selamat atas kerja kerasmu hari ini! Kamu hebat selalu berusaha keras setiap hari. Apakah sempat melakukan hal yang kamu sukai untuk refreshing?',
          aiReplyTranslationTh: 'วันนี้เหนื่อยหน่อยนะคะ สู้ๆ ค่ะ มีเวลาได้ทำสิ่งที่ชอบเพื่อผ่อนคลายบ้างไหมคะ?',
        };
      }
      // 6. Questions to Sensei Nanami
      if (
        /(どう|何|なぜ|どうして|先生|七海|好きですか|ありますか|ですか|？|\?)/u.test(params.userText)
      ) {
        return {
          aiReply: '聞いてくれてありがとう！私は日本語でおしゃべりすることと、美味しいお茶を飲むのが大好きだよ！あなたはどう？',
          aiReplyTranslationId: 'Terima kasih sudah bertanya! Aku paling suka ngobrol santai dalam bahasa Jepang dan minum teh yang enak! Kalau kamu gimana?',
          aiReplyTranslationTh: 'ขอบคุณที่ถามนะคะ! ฉันชอบคุยภาษาญี่ปุ่นและดื่มชาอร่อยๆ มากที่สุดเลย แล้วคุณล่ะคะเป็นอย่างไรบ้าง?',
        };
      }
      // 7. Default Warm Free Talk
      return {
        aiReply: 'うんうん、なるほど！すごく自然にお話しできて素晴らしいですね！それについてもっと詳しく聞かせてくれる？',
        aiReplyTranslationId: 'Begitu ya, bagus sekali caramu bercerita, sangat mengalir alami! Boleh ceritakan lebih banyak tentang hal itu?',
        aiReplyTranslationTh: 'เข้าใจแล้วค่ะ พูดคุยได้เป็นธรรมชาติมากเลย ช่วยเล่าเรื่องนั้นเพิ่มเติมอีกนิดได้ไหมคะ?',
      };
    }

    const isN4 = params.scenarioId.includes('n4');
    if (isN4) {
      if (
        prevAiLower.includes('金曜日') ||
        prevAiLower.includes('図書館') ||
        prevAiLower.includes('教科書') ||
        uLower.includes('金曜日') ||
        uLower.includes('はい') ||
        uLower.includes('楽しみ') ||
        uLower.includes('何時')
      ) {
        return {
          aiReply:
            'よかった！じゃあ金曜日の午後2時に図書館の入り口で会おうね。どの文法のパートが一番難しそう？',
          aiReplyTranslationId:
            'Syukurlah! Kalau begitu mari bertemu hari Jumat jam 2 siang di pintu masuk perpustakaan ya. Bagian tata bahasa mana yang menurutmu paling sulit?',
          aiReplyTranslationTh:
            'ดีเลย! งั้นเจอกันวันศุกร์เวลาบ่าย 2 โมงที่หน้าทางเข้าห้องสมุดนะ ไวยากรณ์ส่วนไหนที่คิดว่ายากที่สุดเหรอ?',
        };
      }
      return {
        aiReply:
          'いい質問だね！毎日30分ずつ重要な文法を復習するのがおすすめだよ。今週の金曜日、図書館で一緒に練習しない？',
        aiReplyTranslationId:
          'Pertanyaan yang bagus! Aku sarankan kamu mengulang tata bahasa penting 30 menit setiap hari. Jumat minggu ini, mau latihan bersama di perpustakaan?',
        aiReplyTranslationTh:
          'เป็นคำถามที่ดีเลย! แนะนำให้ทบทวนไวยากรณ์สำคัญวันละ 30 นาทีนะ วันศุกร์นี้มาฝึกด้วยกันที่ห้องสมุดไหม?',
      };
    }

    // Japanese Kissaten / Konbini
    if (
      prevAiLower.includes('店内') ||
      prevAiLower.includes('持ち帰り') ||
      uLower.includes('店内') ||
      uLower.includes('持ち帰り')
    ) {
      return {
        aiReply:
          'かしこまりました！お砂糖とミルクはお使いになりますか？それともブラックになさいますか？',
        aiReplyTranslationId:
          'Baik, dimengerti! Apakah Anda ingin menggunakan gula dan susu, atau kopi hitam saja (black)?',
        aiReplyTranslationTh:
          'รับทราบค่ะ! จะรับน้ำตาลกับนมด้วยไหมคะ หรือรับเป็นกาแฟดำดีคะ?',
      };
    }
    if (
      prevAiLower.includes('砂糖') ||
      prevAiLower.includes('ミルク') ||
      uLower.includes('砂糖') ||
      uLower.includes('ミルク') ||
      uLower.includes('ブラック') ||
      uLower.includes('大丈夫')
    ) {
      return {
        aiReply:
          'ありがとうございます！すぐにお席までお持ちしますね。今日はこれからどこかへお出かけですか？',
        aiReplyTranslationId:
          'Terima kasih banyak! Segera kami antarkan ke kursi Anda ya. Apakah hari ini setelah ngopi Anda berencana pergi ke suatu tempat?',
        aiReplyTranslationTh:
          'ขอบคุณมากค่ะ! เดี๋ยวจะรีบนำไปเสิร์ฟที่โต๊ะนะคะ วันนี้หลังจากนี้มีแผนจะไปเที่ยวไหนต่อไหมคะ?',
      };
    }
    const hasIceCoffee = uLower.includes('アイスコーヒー') || uLower.includes('aisu');
    const hasCheeseCake = uLower.includes('チーズケーキ') || uLower.includes('keeki');
    const orderedJa =
      hasIceCoffee && hasCheeseCake
        ? 'アイスコーヒーとチーズケーキ'
        : hasIceCoffee
          ? 'アイスコーヒーお一つ'
          : hasCheeseCake
            ? 'ホットコーヒーとチーズケーキ'
            : 'ホットコーヒーお一つ';
    const orderedId =
      hasIceCoffee && hasCheeseCake
        ? 'Es kopi dan cheesecake'
        : hasIceCoffee
          ? 'Satu es kopi'
          : hasCheeseCake
            ? 'Kopi panas dan cheesecake'
            : 'Satu kopi panas';
    return {
      aiReply: `かしこまりました！${orderedJa}ですね。店内でお召し上がりですか、それともお持ち帰りですか？`,
      aiReplyTranslationId: `Baik, dimengerti! ${orderedId} ya. Apakah ingin dinikmati di dalam kafe, atau dibawa pulang?`,
      aiReplyTranslationTh:
        'รับทราบค่ะ! จะรับประทานที่ร้าน หรือรับกลับบ้านดีคะ?',
    };
  }

  // ENGLISH MULTI-TURN CONVERSATION PROGRESSION
  // 1. Hometown / Where do you live
  if (params.scenarioId.includes('hometown') || prevAiLower.includes('where do you live')) {
    if (
      prevAiLower.includes('favorite place near your house') ||
      uLower.includes('favorite place') ||
      uLower.includes('green park') ||
      uLower.includes('local cafe') ||
      uLower.includes('market')
    ) {
      return {
        aiReply: `Spending time at ${ctx.favoritePlace} in ${ctx.city} sounds so relaxing! What do you usually do there on weekends, and who do you go with?`,
        aiReplyTranslationId: `Menghabiskan waktu di ${ctx.favoritePlaceId} di ${ctx.city} terdengar sangat menenangkan! Apa yang biasanya kamu lakukan di sana saat akhir pekan, dan bersama siapa kamu pergi?`,
        aiReplyTranslationTh: `การไปใช้เวลาที่นั่นใน ${ctx.city} ฟังดูผ่อนคลายมากเลย! ปกติคุณทำอะไรที่นั่นในวันหยุดสุดสัปดาห์ และไปกับใครครับ?`,
      };
    }
    if (
      prevAiLower.includes('what do you usually do there') ||
      prevAiLower.includes('how long have you lived')
    ) {
      return {
        aiReply: `That is wonderful! Living in ${ctx.city} with ${ctx.companion} sounds really warm. How long have you lived in ${ctx.city}, and what do you love most about your city?`,
        aiReplyTranslationId: `Luar biasa! Tinggal di ${ctx.city} bersama ${ctx.companionId} terdengar sangat hangat. Sudah berapa lama kamu tinggal di ${ctx.city}, dan apa hal yang paling kamu sukai dari kotamu?`,
        aiReplyTranslationTh: `ยอดเยี่ยมมาก! การอาศัยอยู่ใน ${ctx.city} ฟังดูอบอุ่นมาก คุณอาศัยอยู่ที่นั่นมานานแค่ไหนแล้ว และชอบอะไรที่สุดในเมืองของคุณ?`,
      };
    }
    return {
      aiReply: `Living in ${ctx.city} with ${ctx.companion} sounds really nice! What is your favorite place near your house in ${ctx.city}, like a park or a local cafe?`,
      aiReplyTranslationId: `Tinggal di ${ctx.city} bersama ${ctx.companionId} terdengar sangat menyenangkan! Apa tempat favorit di dekat rumahmu di ${ctx.city}, seperti taman atau kafe lokal?`,
      aiReplyTranslationTh: `การอาศัยอยู่ใน ${ctx.city} ฟังดูดีมากเลย! สถานที่โปรดใกล้ๆ บ้านของคุณใน ${ctx.city} คือที่ไหนเหรอ เช่น สวนสาธารณะหรือคาเฟ่แถวบ้าน?`,
    };
  }

  // 2. Cafe Ordering & Afternoon Plans
  if (params.scenarioId.includes('cafe')) {
    if (
      prevAiLower.includes('presentation topic') ||
      prevAiLower.includes('studying at the library') ||
      prevAiLower.includes('topics are you covering') ||
      uLower.includes('topic') ||
      uLower.includes('marketing') ||
      uLower.includes('technology') ||
      uLower.includes('project')
    ) {
      return {
        aiReply: `A project about ${ctx.studyTopic} sounds super interesting! When is your presentation, and how long will you and ${ctx.companion} practice today?`,
        aiReplyTranslationId: `Proyek tentang ${ctx.studyTopicId} terdengar sangat menarik! Kapan jadwal presentasimu, dan berapa lama kamu bersama ${ctx.companionId} akan berlatih hari ini?`,
        aiReplyTranslationTh: `โปรเจกต์เกี่ยวกับ ${ctx.studyTopic} ฟังดูน่าสนใจมาก! คุณต้องนำเสนอเมื่อไหร่ และวันนี้จะซ้อมกันนานแค่ไหนครับ?`,
      };
    }
    if (uLower.includes('library') || uLower.includes('studying')) {
      return {
        aiReply: `One ${ctx.drinkOrder.replace(/^an?\s+/i, '')} coming right up! Studying at the library with ${ctx.companion} is a great plan. What subject or topic are you studying at the library today?`,
        aiReplyTranslationId: `Satu ${ctx.drinkOrderId} segera disiapkan! Belajar di perpustakaan bersama ${ctx.companionId} adalah rencana yang bagus. Materi atau topik apa yang akan kalian pelajari di perpustakaan hari ini?`,
        aiReplyTranslationTh: `ได้ทันทีครับ! การไปอ่านหนังสือที่ห้องสมุดเป็นแผนที่ดีมาก วันนี้คุณจะไปติววิชาหรือหัวข้ออะไรที่ห้องสมุดเอ่ย?`,
      };
    }
    return {
      aiReply: `One ${ctx.drinkOrder.replace(/^an?\s+/i, '')} coming right up! Best of luck preparing your presentation with ${ctx.companion} this afternoon. What is your presentation topic about?`,
      aiReplyTranslationId: `Satu ${ctx.drinkOrderId} segera disiapkan! Semoga sukses menyiapkan presentasi bersama ${ctx.companionId} sore ini. Apa topik presentasi kalian?`,
      aiReplyTranslationTh: `ได้แล้วครับ! ขอให้การเตรียมงานนำเสนอกับทีมช่วงบ่ายนี้ราบรื่นนะ หัวข้อที่นำเสนอเกี่ยวกับเรื่องอะไรครับ?`,
    };
  }

  // 3. Past Weekend Trip
  if (params.scenarioId.includes('past') || params.scenarioId.includes('weekend')) {
    if (
      prevAiLower.includes('which dish') ||
      prevAiLower.includes('who did you go with') ||
      uLower.includes('favorite dish') ||
      uLower.includes('satay') ||
      uLower.includes('fried rice')
    ) {
      return {
        aiReply: `Eating ${ctx.foodItem} in ${ctx.tripPlace} with ${ctx.companion} sounds so delicious! Would you like to visit ${ctx.tripPlace} again on your next holiday, or try another city?`,
        aiReplyTranslationId: `Makan ${ctx.foodItemId} di ${ctx.tripPlace} bersama ${ctx.companionId} terdengar sangat lezat! Apakah kamu ingin berkunjung ke ${ctx.tripPlace} lagi saat liburan berikutnya, atau mencoba kota lain?`,
        aiReplyTranslationTh: `การได้ทานอาหารอร่อยๆ ที่ ${ctx.tripPlace} ฟังดูน่าประทับใจมาก! วันหยุดครั้งหน้าคุณอยากกลับไปเที่ยว ${ctx.tripPlace} อีก หรืออยากลองไปเมืองอื่นครับ?`,
      };
    }
    return {
      aiReply: `That sounds like an awesome weekend in ${ctx.tripPlace} with ${ctx.companion}! Local food in the cool air is the best. Which dish was your favorite during the trip?`,
      aiReplyTranslationId: `Terdengar seperti akhir pekan yang luar biasa di ${ctx.tripPlace} bersama ${ctx.companionId}! Kuliner lokal di sana memang paling nikmat. Hidangan mana yang paling kamu sukai selama perjalanan?`,
      aiReplyTranslationTh: `ฟังดูเป็นวันหยุดสุดสัปดาห์ที่ยอดเยี่ยมที่ ${ctx.tripPlace} เลย! อาหารท้องถิ่นคือที่สุดแล้ว ชอบเมนูไหนมากที่สุดในทริปนี้ครับ?`,
    };
  }

  // 4. Free Talk with Coach Alex
  if (params.scenarioId.includes('free')) {
    if (
      /\b(hi|hello|hey|morning|evening|how are you|how are things|how do you do)\b/i.test(uLower)
    ) {
      return {
        aiReply: "Hey there! I'm doing awesome, thanks for asking! It is so great connecting with you today. How has your day been going?",
        aiReplyTranslationId: "Hai! Kabarku luar biasa, terima kasih sudah bertanya! Senang sekali bisa terhubung denganmu hari ini. Bagaimana harimu sejauh ini?",
        aiReplyTranslationTh: "สวัสดีครับ! ผมสบายดีมาก ขอบคุณที่ถามนะครับ ดีใจที่ได้คุยกันวันนี้ วันนี้ของคุณเป็นอย่างไรบ้างครับ?",
      };
    }
    if (/\b(food|eat|dinner|lunch|breakfast|pizza|burger|noodle|rice|cook|cooking|delicious)\b/i.test(uLower)) {
      return {
        aiReply: "Oh man, that sounds so good! You're making me hungry just thinking about it. What's your absolute favorite food to eat?",
        aiReplyTranslationId: "Wah, terdengar enak banget! Bikin aku lapar cuma membayangkannya. Apa makanan yang paling kamu sukai?",
        aiReplyTranslationTh: "ว้าว ฟังดูน่าอร่อยมากเลยครับ! แค่คิดก็เริ่มหิวแล้ว อาหารโปรดที่สุดของคุณคืออะไรครับ?",
      };
    }
    if (/\b(movie|film|music|song|game|gaming|hobby|hobbies|travel|reading|book|sports)\b/i.test(uLower)) {
      return {
        aiReply: "Haha, no way, that is so cool! I really love that kind of stuff too! What got you interested in it?",
        aiReplyTranslationId: "Haha, seru banget itu! Aku juga sangat suka hal seperti itu! Apa yang bikin kamu pertama kali tertarik?",
        aiReplyTranslationTh: "ฮ่าๆ ยอดเยี่ยมไปเลยครับ! ผมก็ชอบเรื่องแบบนี้มากเหมือนกัน อะไรทำให้คุณเริ่มสนใจเหรอครับ?",
      };
    }
    if (/\b(busy|tired|work|working|study|studying|exhausted|deadline|school)\b/i.test(uLower)) {
      return {
        aiReply: "You worked really hard today! Make sure you take some time to unwind and relax tonight. How do you usually like to recharge?",
        aiReplyTranslationId: "Kamu sudah bekerja keras sekali hari ini! Pastikan kamu meluangkan waktu santai malam ini ya. Biasanya kamu suka ngapain buat recharge energi?",
        aiReplyTranslationTh: "วันนี้คุณเหนื่อยมากเลย เก่งมากครับ คืนนี้อย่าลืมหาเวลาพักผ่อนคลายเครียดนะครับ ปกติชอบชาร์จพลังด้วยวิธีไหนครับ?",
      };
    }
    return {
      aiReply: "Haha, I love that! That sounds super interesting. Tell me more about that, what happened next?",
      aiReplyTranslationId: "Haha, aku suka ceritamu! Terdengar seru sekali. Ceritakan lebih banyak dong, apa yang terjadi selanjutnya?",
      aiReplyTranslationTh: "ฮ่าๆ ฟังดูน่าสนใจมากเลยครับ ช่วยเล่าให้ฟังต่อหน่อยได้ไหมครับว่าเกิดอะไรขึ้นต่อ?",
    };
  }

  // 5. IELTS / B1 Remote Work Discussion
  return {
    aiReply:
      'Excellent point. Your clause clearly contrasts the benefits and drawbacks. Do you think companies should allow hybrid schedules in the future to balance productivity and teamwork?',
    aiReplyTranslationId:
      'Poin yang sangat tajam. Kalimatmu dengan jelas membandingkan manfaat dan tantangannya. Menurutmu apakah perusahaan sebaiknya menerapkan jadwal kerja hibrida di masa depan untuk menyeimbangkan produktivitas dan kerja sama tim?',
    aiReplyTranslationTh:
      'ประเด็นยอดเยี่ยมมาก คุณเปรียบเทียบข้อดีและข้อเสียได้ชัดเจน คุณคิดว่าบริษัทควรใช้รูปแบบการทำงานแบบไฮบริดในอนาคตไหม?',
  };
}

/**
 * Helper to create a complete BeginnerReplyCard with automatic phonetic Cara Baca
 */
function buildCard(params: {
  id: string;
  badgeId: string;
  badgeTh: string;
  tier: 'easy' | 'mission' | 'rescue';
  text: string;
  targetLang: 'en' | 'ja' | 'zh';
  pronunciation?: string;
  hintId: string;
  hintTh: string;
  contextAnchorId?: string;
  contextAnchorTh?: string;
  wordBreakdown?: Array<{ word: string; reading: string; meaningId: string }>;
}): BeginnerReplyCard {
  let autoPron = '';
  if (params.targetLang === 'ja') {
    autoPron = toPhoneticRomaji(params.text) || params.pronunciation || '';
  } else if (params.targetLang === 'zh') {
    autoPron = toPhoneticPinyin(params.text) || params.pronunciation || '';
  } else {
    autoPron = approximateEnglishPhoneticId(params.text);
  }

  return {
    id: params.id,
    badgeId: params.badgeId,
    badgeTh: params.badgeTh,
    tier: params.tier,
    text: params.text,
    pronunciation: autoPron,
    hintId: params.hintId,
    hintTh: params.hintTh,
    contextAnchorId: params.contextAnchorId,
    contextAnchorTh: params.contextAnchorTh,
    wordBreakdown: params.wordBreakdown || [],
  };
}

/**
 * REAL-TIME CONTEXTUAL 3-OPTION ANSWER GENERATOR
 * Dynamically synthesizes 3 complete reply options (with Cara Baca & Arti)
 * tailored to BOTH the AI's latest spoken question (`lastAiQuestionText`)
 * AND the student's previous answer (`lastUserText`).
 */
export function getBeginnerReplyCards(
  scenarioId: string,
  targetLang: 'en' | 'ja' | 'zh',
  dynamicSuggestions?: Array<{
    text: string;
    hintId: string;
    hintTh: string;
    pronunciation?: string;
    tier?: 'easy' | 'mission' | 'rescue';
    badgeId?: string;
    badgeTh?: string;
  }>,
  lastAiQuestionText?: string,
  lastUserText?: string,
  history?: Array<{ speaker: 'ai' | 'user'; text: string }>
): BeginnerReplyCard[] {
  const aiQ = (lastAiQuestionText || '').toLowerCase();
  const ctx = extractUserConversationContext(lastUserText, history);

  // First synthesize the 3 deterministic, context-aware cards for the exact AI question + user's prior turn
  const contextualCards = synthesizeContextualThreeCards(
    scenarioId,
    targetLang,
    aiQ,
    lastAiQuestionText || '',
    lastUserText || '',
    ctx
  );

  // If the live AI turn returned specific non-generic dynamic suggestions, merge them cleanly into the 3-card set
  if (dynamicSuggestions && dynamicSuggestions.length > 0) {
    const validDynamic = dynamicSuggestions.filter((d) => {
      const t = (d.text || '').trim();
      if (!t || t.length < 3) return false;
      // Ignore generic fallback placeholders so contextual cards always win
      if (/could you tell me a little more about that/i.test(t)) return false;
      if (/yes, i usually do that with my friends on weekends/i.test(t)) return false;
      // Ignore wrong-script dynamic suggestions (e.g. English text suggested for JA/ZH)
      if (targetLang === 'ja' && !/[\u3040-\u30ff\u4e00-\u9faf]/.test(t)) return false;
      if (targetLang === 'zh' && !/[\u4e00-\u9fff]/.test(t)) return false;
      return true;
    });

    if (validDynamic.length >= 3) {
      const tiers: Array<'easy' | 'mission' | 'rescue'> = ['easy', 'mission', 'rescue'];
      const badgesId = [
        'Opsi 1 · Mudah & Singkat (Sesuai Konteks Live)',
        'Opsi 2 · Natural & Kontekstual (Rekomendasi Partner)',
        'Opsi 3 · Lengkap & Sopan (Tindak Lanjut)',
      ];
      const badgesTh = [
        'ตัวเลือก 1 · สั้นและพูดง่าย (ตามบริบทสด)',
        'ตัวเลือก 2 · เป็นธรรมชาติและครบถ้วน (แนะนำ)',
        'ตัวเลือก 3 · สุภาพและสมบูรณ์',
      ];
      return validDynamic.slice(0, 3).map((dyn, idx) =>
        buildCard({
          id: `dyn_live_${idx}`,
          badgeId: dyn.badgeId || badgesId[idx] || badgesId[0],
          badgeTh: dyn.badgeTh || badgesTh[idx] || badgesTh[0],
          tier: dyn.tier || tiers[idx] || 'mission',
          text: dyn.text,
          targetLang,
          pronunciation: dyn.pronunciation,
          hintId: dyn.hintId,
          hintTh: dyn.hintTh || dyn.hintId,
          contextAnchorId: contextualCards[idx]?.contextAnchorId,
          contextAnchorTh: contextualCards[idx]?.contextAnchorTh,
        })
      );
    }
  }

  return contextualCards;
}

function synthesizeContextualThreeCards(
  scenarioId: string,
  targetLang: 'en' | 'ja' | 'zh',
  aiQ: string,
  rawAiText: string,
  lastUserText: string,
  ctx: ExtractedUserContext
): BeginnerReplyCard[] {
  const hasPreviousUserTurn = Boolean(lastUserText && lastUserText.trim().length > 0);

  // ============================================================================
  // JAPANESE (JA) REAL-TIME CONTEXTUAL 3-OPTION GENERATOR
  // ============================================================================
  if (targetLang === 'ja') {
    // 1. Follow-up: Sugar & Milk or Black coffee ("お砂糖とミルク", "ブラック")
    if (aiQ.includes('砂糖') || aiQ.includes('ミルク') || aiQ.includes('ブラック')) {
      return [
        buildCard({
          id: 'ja_sugar_1',
          badgeId: 'Opsi 1 · Mudah & Singkat (Pakai Susu Saja)',
          badgeTh: 'ตัวเลือก 1 · สั้นและง่าย (ใส่นมอย่างเดียว)',
          tier: 'easy',
          text: 'ミルクだけお願いします。ありがとうございます。',
          targetLang: 'ja',
          pronunciation: 'Miruku dake onegaishimasu. Arigatou gozaimasu.',
          hintId: 'Tolong tambahkan susu saja. Terima kasih banyak.',
          hintTh: 'ขอนมอย่างเดียวครับ/ค่ะ ขอบคุณมากครับ/ค่ะ',
          contextAnchorId: 'Menjawab pertanyaan Partner tentang tambahan gula & susu',
          wordBreakdown: [
            { word: 'ミルクだけ', reading: 'miruku dake', meaningId: 'susu saja' },
            { word: 'お願いします', reading: 'onegaishimasu', meaningId: 'tolong ya' },
          ],
        }),
        buildCard({
          id: 'ja_sugar_2',
          badgeId: 'Opsi 2 · Natural & Kontekstual (Gula + Susu)',
          badgeTh: 'ตัวเลือก 2 · เป็นธรรมชาติ (รับทั้งน้ำตาลและนม)',
          tier: 'mission',
          text: 'はい、お砂糖とミルクを一つずつお願いします。',
          targetLang: 'ja',
          pronunciation: 'Hai, o-satou to miruku o hitotsu zutsu onegaishimasu.',
          hintId: 'Ya, tolong berikan gula dan susu masing-masing satu.',
          hintTh: 'รับครับ/ค่ะ ขอน้ำตาลและนมอย่างละ 1 ที่ครับ/ค่ะ',
          contextAnchorId: 'Menjawab pertanyaan Partner tentang gula & susu secara lengkap',
          wordBreakdown: [
            { word: 'お砂糖とミルク', reading: 'o-satou to miruku', meaningId: 'gula dan susu' },
            { word: '一つずつ', reading: 'hitotsu zutsu', meaningId: 'masing-masing satu' },
          ],
        }),
        buildCard({
          id: 'ja_sugar_3',
          badgeId: 'Opsi 3 · Lengkap & Sopan (Kopi Hitam / Tanpa Gula)',
          badgeTh: 'ตัวเลือก 3 · สุภาพ (ดื่มกาแฟดำ ไม่ใส่น้ำตาล)',
          tier: 'rescue',
          text: 'いいえ、ブラックで大丈夫です。ありがとうございます。',
          targetLang: 'ja',
          pronunciation: 'Iie, burakku de daijoubu desu. Arigatou gozaimasu.',
          hintId: 'Tidak perlu, kopi hitam saja sudah cukup. Terima kasih banyak.',
          hintTh: 'ไม่เป็นไรครับ/ค่ะ ขอเป็นกาแฟดำได้เลย ขอบคุณครับ/ค่ะ',
          contextAnchorId: 'Menolak tambahan gula/susu dengan sopan',
          wordBreakdown: [
            { word: 'ブラックで', reading: 'burakku de', meaningId: 'kopi hitam saja' },
            { word: '大丈夫です', reading: 'daijoubu desu', meaningId: 'tidak apa-apa / cukup' },
          ],
        }),
      ];
    }

    // 2. Follow-up: Dine-in vs Takeout ("店内でお召し上がり", "お持ち帰り")
    if (aiQ.includes('店内') || aiQ.includes('持ち帰り') || aiQ.includes('袋')) {
      return [
        buildCard({
          id: 'ja_dine_1',
          badgeId: 'Opsi 1 · Mudah & Singkat (Makan di Sini)',
          badgeTh: 'ตัวเลือก 1 · สั้นและง่าย (ทานที่ร้าน)',
          tier: 'easy',
          text: 'はい、店内でお願いします。ありがとうございます。',
          targetLang: 'ja',
          pronunciation: 'Hai, tennai de onegaishimasu. Arigatou gozaimasu.',
          hintId: 'Ya, saya makan/minum di dalam kafe, tolong. Terima kasih banyak.',
          hintTh: 'ใช่ครับ/ค่ะ ขอทานที่ร้านนะครับ/คะ ขอบคุณมากครับ/ค่ะ',
          contextAnchorId: 'Menjawab pertanyaan Partner apakah makan di tempat atau dibawa pulang',
          wordBreakdown: [
            { word: '店内で', reading: 'tennai de', meaningId: 'di dalam kafe' },
            { word: 'お願いします', reading: 'onegaishimasu', meaningId: 'tolong (sopan)' },
          ],
        }),
        buildCard({
          id: 'ja_dine_2',
          badgeId: 'Opsi 2 · Natural & Kontekstual (Bawa Pulang + Kantong)',
          badgeTh: 'ตัวเลือก 2 · เป็นธรรมชาติ (รับกลับบ้าน + ขอถุง)',
          tier: 'mission',
          text: 'お持ち帰りでお願いします。袋を一つください。',
          targetLang: 'ja',
          pronunciation: 'O-mochikaeri de onegaishimasu. Fukuro o hitotsu kudasai.',
          hintId: 'Tolong dibungkus untuk dibawa pulang. Tolong berikan satu kantong.',
          hintTh: 'ขอรับกลับบ้านครับ/ค่ะ ขอถุง 1 ใบด้วยครับ/ค่ะ',
          contextAnchorId: 'Memilih dibawa pulang beserta permintaan kantong',
          wordBreakdown: [
            { word: 'お持ち帰りで', reading: 'o-mochikaeri de', meaningId: 'dibawa pulang' },
            { word: '袋を一つ', reading: 'fukuro o hitotsu', meaningId: 'satu kantong' },
          ],
        }),
        buildCard({
          id: 'ja_dine_3',
          badgeId: 'Opsi 3 · Lengkap & Sopan (Duduk Dekat Jendela)',
          badgeTh: 'ตัวเลือก 3 · ประโยคสมบูรณ์ (ทานที่ร้านริมหน้าต่าง)',
          tier: 'rescue',
          text: '店内でお願いします。窓際の席に座ってもいいですか。',
          targetLang: 'ja',
          pronunciation: 'Tennai de onegaishimasu. Madogiwa no seki ni suwatte mo ii desu ka.',
          hintId: 'Saya makan di sini, tolong. Apakah boleh saya duduk di kursi dekat jendela?',
          hintTh: 'ทานที่ร้านครับ/ค่ะ ขอนั่งที่โต๊ะริมหน้าต่างได้ไหมครับ/คะ?',
          contextAnchorId: 'Makan di kafe sekaligus menanyakan kursi dengan sopan',
          wordBreakdown: [
            { word: '窓際の席', reading: 'madogiwa no seki', meaningId: 'kursi dekat jendela' },
            { word: '座ってもいいですか', reading: 'suwatte mo ii desu ka', meaningId: 'bolehkah duduk?' },
          ],
        }),
      ];
    }

    // 3. Follow-up: Plans after cafe ("お出かけですか", "これから")
    if (aiQ.includes('お出かけ') || aiQ.includes('これから')) {
      return [
        buildCard({
          id: 'ja_plan_1',
          badgeId: 'Opsi 1 · Mudah & Singkat (Ke Perpustakaan)',
          badgeTh: 'ตัวเลือก 1 · สั้นและง่าย (ไปห้องสมุด)',
          tier: 'easy',
          text: 'はい、これから図書館へ勉強しに行きます。',
          targetLang: 'ja',
          pronunciation: 'Hai, kore kara toshokan e benkyou shi ni ikimasu.',
          hintId: 'Ya, setelah ini saya akan pergi ke perpustakaan untuk belajar.',
          hintTh: 'ใช่ครับ/ค่ะ หลังจากนี้จะไปอ่านหนังสือที่ห้องสมุดครับ/ค่ะ',
          contextAnchorId: 'Menjawab pertanyaan Partner tentang rencana setelah dari kafe',
        }),
        buildCard({
          id: 'ja_plan_2',
          badgeId: 'Opsi 2 · Natural & Kontekstual (Bertemu Teman)',
          badgeTh: 'ตัวเลือก 2 · เป็นธรรมชาติ (ไปพบเพื่อน)',
          tier: 'mission',
          text: 'コーヒーを飲んだあとで、友だちと買い物に行きます。',
          targetLang: 'ja',
          pronunciation: 'Koohii o nonda ato de, tomodachi to kaimono ni ikimasu.',
          hintId: 'Setelah minum kopi, saya akan pergi berbelanja bersama teman.',
          hintTh: 'หลังดื่มกาแฟเสร็จ ฉันจะไปซื้อของกับเพื่อนครับ/ค่ะ',
          contextAnchorId: 'Menceritakan kegiatan bersama teman setelah ngopi',
        }),
        buildCard({
          id: 'ja_plan_3',
          badgeId: 'Opsi 3 · Lengkap & Sopan (Bersantai di Kafe)',
          badgeTh: 'ตัวเลือก 3 · สุภาพ (พักผ่อนอ่านหนังสือที่ร้าน)',
          tier: 'rescue',
          text: 'いいえ、今日はここでゆっくり本を読みます。',
          targetLang: 'ja',
          pronunciation: 'Iie, kyou wa koko de yukkuri hon o yomimasu.',
          hintId: 'Tidak, hari ini saya ingin bersantai membaca buku di sini.',
          hintTh: 'ไม่ครับ/ค่ะ วันนี้ตั้งใจจะนั่งอ่านหนังสือสบายๆ ที่นี่ครับ/ค่ะ',
          contextAnchorId: 'Menjawab bahwa ingin bersantai di kafe',
        }),
      ];
    }

    // 4. Senpai Follow-up: Library practice on Friday / Textbook summary ("金曜日", "図書館", "教科書", "パート")
    if (
      aiQ.includes('金曜日') ||
      aiQ.includes('図書館') ||
      aiQ.includes('教科書') ||
      aiQ.includes('パート')
    ) {
      return [
        buildCard({
          id: 'ja_senpai_f1',
          badgeId: 'Opsi 1 · Mudah & Singkat (Setuju Latihan)',
          badgeTh: 'ตัวเลือก 1 · สั้นและง่าย (ตกลงไปฝึกด้วยกัน)',
          tier: 'easy',
          text: 'はい、ぜひお願いします！とても楽しみです。',
          targetLang: 'ja',
          pronunciation: 'Hai, zehi onegaishimasu! Totemo tanoshimi desu.',
          hintId: 'Ya, tentu saja mau! Saya sangat menantikannya, mohon bantuannya.',
          hintTh: 'ได้เลยครับ/ค่ะ รบกวนด้วยนะครับ/คะ ตั้งตารอมากเลย!',
          contextAnchorId: 'Menerima ajakan Senpai untuk belajar bersama',
        }),
        buildCard({
          id: 'ja_senpai_f2',
          badgeId: 'Opsi 2 · Natural & Kontekstual (Tanya Jam di Perpustakaan)',
          badgeTh: 'ตัวเลือก 2 · เป็นธรรมชาติ (ถามเวลานัดที่ห้องสมุด)',
          tier: 'mission',
          text: 'ありがとうございます！金曜日は何時に図書館へ行ったらいいですか。',
          targetLang: 'ja',
          pronunciation: 'Arigatou gozaimasu! Kinyoubi wa nanji ni toshokan e ittara ii desu ka.',
          hintId: 'Terima kasih banyak! Hari Jumat sebaiknya saya datang ke perpustakaan jam berapa?',
          hintTh: 'ขอบคุณมากครับ/ค่ะ! วันศุกร์ควรไปที่ห้องสมุดกี่โมงดีครับ/คะ?',
          contextAnchorId: 'Menjawab ajakan Senpai sekaligus menanyakan jam bertemu',
        }),
        buildCard({
          id: 'ja_senpai_f3',
          badgeId: 'Opsi 3 · Lengkap & Sopan (Sebutkan Materi Sulit)',
          badgeTh: 'ตัวเลือก 3 · สุภาพและครบถ้วน (บอกบทที่ยังไม่เข้าใจ)',
          tier: 'rescue',
          text: '助かります！条件形の文法がまだ難しいので、教えてください。',
          targetLang: 'ja',
          pronunciation: 'Tasukarimasu! Joukenkei no bunpou ga mada muzukashii node, oshiete kudasai.',
          hintId: 'Sangat terbantu! Karena tata bahasa bentuk pengandaian masih sulit, tolong ajarkan saya.',
          hintTh: 'ช่วยได้มากเลยครับ/ค่ะ! เพราะไวยากรณ์รูปเงื่อนไขยังยากอยู่ ช่วยสอนให้หน่อยนะครับ/คะ',
          contextAnchorId: 'Menjelaskan bagian materi ujian yang masih sulit kepada Senpai',
        }),
      ];
    }

    // 5. Japanese Senpai Opening ("レポート", "忙しそう", "困っている")
    if (scenarioId.includes('n4') || aiQ.includes('レポート') || aiQ.includes('困っている')) {
      return [
        buildCard({
          id: 'ja_senpai_1',
          badgeId: 'Opsi 1 · Mudah & Singkat (Minta Ajarkan Laporan)',
          badgeTh: 'ตัวเลือก 1 · สั้นและง่าย (ขอให้ช่วยสอนเขียนรายงาน)',
          tier: 'easy',
          text: 'レポートが難しいので、書き方を教えていただけますか。',
          targetLang: 'ja',
          pronunciation: 'Repooto ga muzukashii node, kakikata o oshiete itadakemasu ka.',
          hintId: 'Karena laporannya sulit, bisakah Senpai mengajarkan cara menulisnya?',
          hintTh: 'เพราะรายงานยากมาก ช่วยสอนวิธีเขียนให้หน่อยได้ไหมครับ/คะ?',
          contextAnchorId: 'Menjawab pertanyaan Senpai tentang kesulitan tugas kampus',
        }),
        buildCard({
          id: 'ja_senpai_2',
          badgeId: 'Opsi 2 · Natural & Kontekstual (Saran Belajar Ujian)',
          badgeTh: 'ตัวเลือก 2 · เป็นธรรมชาติ (ขอคำแนะนำเรื่องสอบสัปดาห์หน้า)',
          tier: 'mission',
          text: '来週大切なテストがあるので、毎日どう勉強したらいいですか。',
          targetLang: 'ja',
          pronunciation: 'Raishuu taisetsu na tesuto ga aru node, mainichi dou benkyou shitara ii desu ka.',
          hintId: 'Karena minggu depan ada ujian penting, sebaiknya setiap hari saya belajar bagaimana?',
          hintTh: 'เพราะสัปดาห์หน้ามีสอบสำคัญ ทุกวันควรจะฝึกเรียนอย่างไรดีครับ/คะ?',
          contextAnchorId: 'Meminta saran belajar kepada Senpai menggunakan pola ~node dan ~tara',
        }),
        buildCard({
          id: 'ja_senpai_3',
          badgeId: 'Opsi 3 · Lengkap & Sopan (Latihan Percakapan)',
          badgeTh: 'ตัวเลือก 3 · สุภาพ (ขอฝึกสนทนาภาษาญี่ปุ่นด้วยกัน)',
          tier: 'rescue',
          text: '日本語の会話がもっと上手になりたいので、練習を手伝ってください。',
          targetLang: 'ja',
          pronunciation: 'Nihongo no kaiwa ga motto jouzu ni naritai node, renshuu o tetsudatte kudasai.',
          hintId: 'Karena saya ingin lebih mahir bercakap-cakap bahasa Jepang, tolong bantu latihan saya.',
          hintTh: 'เพราะอยากพูดภาษาญี่ปุ่นให้เก่งขึ้น ช่วยซ้อมสนทนาให้หน่อยนะครับ/คะ',
          contextAnchorId: 'Meminta bantuan latihan percakapan bahasa Jepang secara sopan',
        }),
      ];
    }

    // 6. Japanese Kissaten Opening (Default JA)
    return [
      buildCard({
        id: 'ja_kissaten_1',
        badgeId: 'Opsi 1 · Mudah & Singkat (Pesan Kopi Panas)',
        badgeTh: 'ตัวเลือก 1 · สั้นและง่าย (สั่งกาแฟร้อน 1 แก้ว)',
        tier: 'easy',
        text: 'すみません、ホットコーヒーを一つください。',
        targetLang: 'ja',
        pronunciation: 'Sumimasen, hotto koohii o hitotsu kudasai.',
        hintId: 'Permisi, tolong berikan saya satu kopi panas.',
        hintTh: 'ขอโทษนะคะ/ครับ ขอกาแฟร้อน 1 แก้วค่ะ/ครับ',
        contextAnchorId: 'Menjawab pertanyaan pelayan kafe untuk memesan minuman',
      }),
      buildCard({
        id: 'ja_kissaten_2',
        badgeId: 'Opsi 2 · Natural & Kontekstual (Kopi Panas + Cheesecake)',
        badgeTh: 'ตัวเลือก 2 · เป็นธรรมชาติ (สั่งกาแฟร้อนและชีสเค้ก)',
        tier: 'mission',
        text: 'すみません、ホットコーヒーを一つとチーズケーキを一つください。',
        targetLang: 'ja',
        pronunciation: 'Sumimasen, hotto koohii o hitotsu to chiizukeeki o hitotsu kudasai.',
        hintId: 'Permisi, tolong berikan satu kopi panas dan satu potong cheesecake.',
        hintTh: 'ขอโทษครับ/ค่ะ ขอกาแฟร้อน 1 แก้ว และชีสเค้ก 1 ชิ้นครับ/ค่ะ',
        contextAnchorId: 'Memesan menu rekomendasi kafe secara lengkap dengan partikel ~o',
      }),
      buildCard({
        id: 'ja_kissaten_3',
        badgeId: 'Opsi 3 · Lengkap & Sopan (Es Kopi + Makan di Sini)',
        badgeTh: 'ตัวเลือก 3 · สุภาพและครบถ้วน (สั่งกาแฟเย็นทานที่ร้าน)',
        tier: 'rescue',
        text: 'アイスコーヒーを一つお願いします。店内で飲みます。',
        targetLang: 'ja',
        pronunciation: 'Aisu koohii o hitotsu onegaishimasu. Tennai de nomimasu.',
        hintId: 'Tolong satu es kopi. Saya akan meminumnya di dalam kafe.',
        hintTh: 'ขอกาแฟเย็น 1 แก้วครับ/ค่ะ จะดื่มที่ร้านครับ/ค่ะ',
        contextAnchorId: 'Memesan es kopi sekaligus menyebutkan makan di tempat',
      }),
    ];
  }

  // ============================================================================
  // MANDARIN CHINESE (ZH) REAL-TIME CONTEXTUAL 3-OPTION GENERATOR
  // ============================================================================
  if (targetLang === 'zh') {
    if (aiQ.includes('咖啡') || aiQ.includes('喝') || aiQ.includes('点') || scenarioId.includes('cafe')) {
      return [
        buildCard({
          id: 'zh_cafe_1',
          badgeId: 'Opsi 1 · Mudah & Singkat (Pesan Kopi Panas)',
          badgeTh: 'ตัวเลือก 1 · สั้นและพูดง่าย (สั่งกาแฟร้อน)',
          tier: 'easy',
          text: '我想点一杯热咖啡，谢谢。',
          targetLang: 'zh',
          hintId: 'Saya mau pesan satu kopi panas, terima kasih.',
          hintTh: 'ฉันอยากสั่งกาแฟร้อนหนึ่งแก้ว ขอบคุณค่ะ/ครับ',
          contextAnchorId: 'Memesan minuman dengan sopan memakai 我想点...',
        }),
        buildCard({
          id: 'zh_cafe_2',
          badgeId: 'Opsi 2 · Natural & Kontekstual (Es Kopi & Kurangi Gula)',
          badgeTh: 'ตัวเลือก 2 · เป็นธรรมชาติ (กาแฟเย็นหวานน้อย)',
          tier: 'mission',
          text: '请给我一杯冰美式咖啡，少糖，在这里喝。',
          targetLang: 'zh',
          hintId: 'Tolong buatkan saya satu es americano, sedikit gula, minum di sini.',
          hintTh: 'ขออเมริกาโน่เย็นหวานน้อยหนึ่งแก้ว ดื่มที่นี่ค่ะ/ครับ',
          contextAnchorId: 'Menyebutkan preferensi rasa dan minum di tempat',
        }),
        buildCard({
          id: 'zh_cafe_3',
          badgeId: 'Opsi 3 · Lengkap & Sopan (Tanya Rekomendasi Menu)',
          badgeTh: 'ตัวเลือก 3 · สุภาพ (ถามเมนูแนะนำและสั่งอาหาร)',
          tier: 'rescue',
          text: '今天有什么推荐的饮料吗？我想和朋友一起喝点儿东西。',
          targetLang: 'zh',
          hintId: 'Hari ini ada minuman rekomendasi apa? Saya ingin minum sesuatu bersama teman.',
          hintTh: 'วันนี้มีเครื่องดื่มแนะนำอะไรไหมคะ/ครับ อยากดื่มอะไรสักหน่อยกับเพื่อน',
          contextAnchorId: 'Bertanya rekomendasi lalu menyampaikan rencana bersama teman',
        }),
      ];
    }

    if (
      aiQ.includes('学习') ||
      aiQ.includes('在家') ||
      aiQ.includes('练习') ||
      aiQ.includes('汉语') ||
      aiQ.includes('中文') ||
      scenarioId.includes('tone') ||
      scenarioId.includes('le') ||
      scenarioId.includes('free')
    ) {
      return [
        buildCard({
          id: 'zh_study_1',
          badgeId: 'Opsi 1 · Mudah & Singkat (Belajar di Rumah)',
          badgeTh: 'ตัวเลือก 1 · สั้นและพูดง่าย (เรียนที่บ้านทุกวัน)',
          tier: 'easy',
          text: '我每天都在家里学习汉语。',
          targetLang: 'zh',
          hintId: 'Saya setiap hari belajar bahasa Mandarin di rumah.',
          hintTh: 'ฉันเรียนภาษาจีนที่บ้านทุกวัน',
          contextAnchorId: 'Pola urutan waktu + tempat (在家里) sebelum kata kerja',
        }),
        buildCard({
          id: 'zh_study_2',
          badgeId: 'Opsi 2 · Natural & Kontekstual (Sudah Minum & Belajar)',
          badgeTh: 'ตัวเลือก 2 · เป็นธรรมชาติ (ใช้ “了” บอกเหตุการณ์ที่ทำแล้ว)',
          tier: 'mission',
          text: '今天我喝了咖啡，然后和朋友练习说中文了。',
          targetLang: 'zh',
          hintId: 'Hari ini saya sudah minum kopi, lalu berlatih bicara Mandarin bersama teman.',
          hintTh: 'วันนี้ฉันดื่มกาแฟแล้ว จากนั้นก็ฝึกพูดภาษาจีนกับเพื่อนแล้ว',
          contextAnchorId: 'Mempraktikkan partikel 了 dan urutan aktivitas harian',
        }),
        buildCard({
          id: 'zh_study_3',
          badgeId: 'Opsi 3 · Lengkap & Sopan (Tanya Koreksi ke Tutor)',
          badgeTh: 'ตัวเลือก 3 · สุภาพ (ขอให้คู่สนทนาช่วยแก้คำที่พูดผิด)',
          tier: 'rescue',
          text: '如果我说得不太自然，请随时纠正我，谢谢你！',
          targetLang: 'zh',
          hintId: 'Kalau ucapanku kurang natural, tolong koreksi aku kapan saja ya, terima kasih!',
          hintTh: 'ถ้าฉันพูดยังไม่ค่อยเป็นธรรมชาติ ช่วยแก้ให้ได้เลยนะคะ/ครับ ขอบคุณมาก!',
          contextAnchorId: 'Meminta masukan langsung jika ada kesalahan nada atau urutan kata',
        }),
      ];
    }

    return [
      buildCard({
        id: 'zh_free_1',
        badgeId: 'Opsi 1 · Mudah & Singkat (Sapa Balik & Kabar Baik)',
        badgeTh: 'ตัวเลือก 1 · สั้นและพูดง่าย (ทักทายกลับและบอกว่าสบายดี)',
        tier: 'easy',
        text: '你好！我今天很好，你呢？',
        targetLang: 'zh',
        hintId: 'Halo! Hari ini aku baik-baik saja, bagaimana denganmu?',
        hintTh: 'สวัสดี! วันนี้ฉันสบายดี แล้วคุณล่ะ?',
        contextAnchorId: 'Membalas sapaan secara ramah dalam percakapan sehari-hari',
      }),
      buildCard({
        id: 'zh_free_2',
        badgeId: 'Opsi 2 · Natural & Kontekstual (Cerita Hobi & Akhir Pekan)',
        badgeTh: 'ตัวเลือก 2 · เป็นธรรมชาติ (เล่าเรื่องงานอดิเรก)',
        tier: 'mission',
        text: '我周末喜欢在家里看电影，有时候也出去散步。',
        targetLang: 'zh',
        hintId: 'Saat akhir pekan aku suka menonton film di rumah, kadang juga keluar jalan-jalan.',
        hintTh: 'ช่วงสุดสัปดาห์ฉันชอบดูหนังอยู่ที่บ้าน บางครั้งก็ออกไปเดินเล่นข้างนอก',
        contextAnchorId: 'Menceritakan kebiasaan akhir pekan dengan urutan tempat yang tepat',
      }),
      buildCard({
        id: 'zh_free_3',
        badgeId: 'Opsi 3 · Lengkap & Sopan (Ajak Latihan Topik Baru)',
        badgeTh: 'ตัวเลือก 3 · สุภาพและครบถ้วน (ชวนคุยหัวข้อใหม่)',
        tier: 'rescue',
        text: '我们今天可以多练习日常对话吗？我想说得更流利。',
        targetLang: 'zh',
        hintId: 'Hari ini bisakah kita lebih banyak berlatih percakapan sehari-hari? Aku ingin bicara lebih lancar.',
        hintTh: 'วันนี้เราซ้อมบทสนทนาประจำวันเพิ่มได้ไหมคะ/ครับ? ฉันอยากพูดให้คล่องขึ้น',
        contextAnchorId: 'Menyampaikan tujuan latihan secara jelas kepada partner',
      }),
    ];
  }

  // ============================================================================
  // ENGLISH (EN) REAL-TIME CONTEXTUAL 3-OPTION GENERATOR
  // ============================================================================

  // 1. Follow-up Question: "What is your favorite place near your house?"
  if (
    aiQ.includes('favorite place near your house') ||
    aiQ.includes('park or a local cafe') ||
    aiQ.includes('what is near your house')
  ) {
    return [
      buildCard({
        id: 'en_favplace_1',
        badgeId: `Opsi 1 · Mudah & Singkat (Taman di ${ctx.city})`,
        badgeTh: `ตัวเลือก 1 · สั้นและพูดง่าย (สวนสาธารณะใน ${ctx.city})`,
        tier: 'easy',
        text: `My favorite place near my house in ${ctx.city} is a green park. I often walk there in the afternoon.`,
        targetLang: 'en',
        hintId: `Tempat favorit di dekat rumah saya di ${ctx.city} adalah taman hijau. Saya sering jalan sore di sana.`,
        hintTh: `สถานที่โปรดใกล้บ้านฉันใน ${ctx.city} คือสวนสาธารณะสีเขียว ฉันมักไปเดินเล่นตอนบ่าย`,
        contextAnchorId: `Menjawab pertanyaan Partner tentang tempat favorit di dekat rumahmu (${ctx.city})`,
      }),
      buildCard({
        id: 'en_favplace_2',
        badgeId: `Opsi 2 · Natural & Kontekstual (Kafe Bersama ${ctx.companionId})`,
        badgeTh: `ตัวเลือก 2 · เป็นธรรมชาติ (คาเฟ่ใกล้บ้านใน ${ctx.city})`,
        tier: 'mission',
        text: `There is a cozy local cafe near my house in ${ctx.city}. I love going there with ${ctx.companion} on weekends.`,
        targetLang: 'en',
        hintId: `Ada kafe lokal yang nyaman di dekat rumah saya di ${ctx.city}. Saya suka pergi ke sana bersama ${ctx.companionId} saat akhir pekan.`,
        hintTh: `มีคาเฟ่เล็กๆ ที่อบอุ่นอยู่ใกล้บ้านใน ${ctx.city} ฉันชอบไปที่นั่นในวันหยุดสุดสัปดาห์`,
        contextAnchorId: `Menyambung jawabanmu sebelumnya tentang tinggal di ${ctx.city} bersama ${ctx.companionId}`,
      }),
      buildCard({
        id: 'en_favplace_3',
        badgeId: 'Opsi 3 · Lengkap & Sopan (Pasar Malam Kuliner)',
        badgeTh: 'ตัวเลือก 3 · ประโยคสมบูรณ์ (ตลาดกลางคืนใกล้บ้าน)',
        tier: 'rescue',
        text: `I really like the traditional market near my home in ${ctx.city} because we can buy delicious local snacks there.`,
        targetLang: 'en',
        hintId: `Saya sangat menyukai pasar tradisional di dekat rumah saya di ${ctx.city} karena kami bisa membeli jajanan lokal yang lezat di sana.`,
        hintTh: `ฉันชอบตลาดแถวบ้านใน ${ctx.city} มาก เพราะเราสามารถซื้อขนมท้องถิ่นอร่อยๆ ได้ที่นั่น`,
        contextAnchorId: `Memberikan alasan lengkap mengapa menyukai tempat di dekat rumah (${ctx.city})`,
      }),
    ];
  }

  // 2. Follow-up Question: "What do you usually do there on weekends, and who do you go with?"
  if (
    aiQ.includes('what do you usually do there') ||
    (aiQ.includes('on weekends') && aiQ.includes('who do you go with'))
  ) {
    return [
      buildCard({
        id: 'en_weekend_act_1',
        badgeId: 'Opsi 1 · Mudah & Singkat (Jalan Santai & Olahraga)',
        badgeTh: 'ตัวเลือก 1 · สั้นและพูดง่าย (เดินเล่นและออกกำลังกาย)',
        tier: 'easy',
        text: `I usually go jogging and enjoy the fresh air there with ${ctx.companion}.`,
        targetLang: 'en',
        hintId: `Saya biasanya olahraga lari pagi dan menikmati udara segar di sana bersama ${ctx.companionId}.`,
        hintTh: `ปกติฉันจะไปวิ่งจ็อกกิ้งและรับอากาศบริสุทธิ์ที่นั่น`,
        contextAnchorId: `Menjawab kegiatan akhir pekan di ${ctx.favoritePlaceId} (${ctx.city})`,
      }),
      buildCard({
        id: 'en_weekend_act_2',
        badgeId: 'Opsi 2 · Natural & Kontekstual (Ngobrol & Minum Kopi)',
        badgeTh: 'ตัวเลือก 2 · เป็นธรรมชาติ (พูดคุยและพักผ่อนวันหยุด)',
        tier: 'mission',
        text: `On weekends, I go to ${ctx.favoritePlace} in ${ctx.city} with ${ctx.companion} to relax, drink coffee, and talk together.`,
        targetLang: 'en',
        hintId: `Saat akhir pekan, saya pergi ke ${ctx.favoritePlaceId} di ${ctx.city} bersama ${ctx.companionId} untuk bersantai, minum kopi, dan mengobrol.`,
        hintTh: `ในวันหยุดสุดสัปดาห์ ฉันจะไปพักผ่อน ดื่มกาแฟ และพูดคุยกันที่นั่น`,
        contextAnchorId: `Menghubungkan tempat favorit (${ctx.favoritePlaceId}) dengan keluarga/temanmu`,
      }),
      buildCard({
        id: 'en_weekend_act_3',
        badgeId: 'Opsi 3 · Lengkap & Sopan (Baca Buku & Foto Bersama)',
        badgeTh: 'ตัวเลือก 3 · ประโยคสมบูรณ์ (อ่านหนังสือและถ่ายรูป)',
        tier: 'rescue',
        text: `Sometimes I go there with my friends to read books and take nice photos in the afternoon.`,
        targetLang: 'en',
        hintId: `Kadang-kadang saya pergi ke sana bersama teman-teman untuk membaca buku dan mengambil foto yang bagus di sore hari.`,
        hintTh: `บางครั้งฉันก็ไปที่นั่นกับเพื่อนๆ เพื่ออ่านหนังสือและถ่ายรูปสวยๆ ตอนบ่าย`,
        contextAnchorId: 'Menjelaskan variasi aktivitas sore hari secara natural',
      }),
    ];
  }

  // 3. Follow-up Question: "How long have you lived there?"
  if (aiQ.includes('how long have you lived') || aiQ.includes('love most about your city')) {
    return [
      buildCard({
        id: 'en_howlong_1',
        badgeId: 'Opsi 1 · Mudah & Singkat (Tinggal 5 Tahun)',
        badgeTh: 'ตัวเลือก 1 · สั้นและพูดง่าย (อาศัยอยู่มา 5 ปี)',
        tier: 'easy',
        text: `I have lived in ${ctx.city} for five years with ${ctx.companion}.`,
        targetLang: 'en',
        hintId: `Saya sudah tinggal di ${ctx.city} selama lima tahun bersama ${ctx.companionId}.`,
        hintTh: `ฉันอาศัยอยู่ใน ${ctx.city} มาห้าปีแล้ว`,
        contextAnchorId: `Menjawab pertanyaan Partner tentang berapa lama tinggal di ${ctx.city}`,
      }),
      buildCard({
        id: 'en_howlong_2',
        badgeId: 'Opsi 2 · Natural & Kontekstual (Sejak Kecil & Suka Suasananya)',
        badgeTh: 'ตัวเลือก 2 · เป็นธรรมชาติ (อยู่มาตั้งแต่เด็กและชอบบรรยากาศ)',
        tier: 'mission',
        text: `I have lived in ${ctx.city} since childhood, and I love the friendly people and delicious local food.`,
        targetLang: 'en',
        hintId: `Saya sudah tinggal di ${ctx.city} sejak kecil, dan saya sangat menyukai warganya yang ramah serta makanan lokalnya yang lezat.`,
        hintTh: `ฉันอาศัยอยู่ใน ${ctx.city} มาตั้งแต่เด็ก และชอบผู้คนที่เป็นมิตรรวมถึงอาหารท้องถิ่นอร่อยๆ`,
        contextAnchorId: `Menjawab lama tinggal sekaligus hal yang paling disukai dari ${ctx.city}`,
      }),
      buildCard({
        id: 'en_howlong_3',
        badgeId: 'Opsi 3 · Lengkap & Sopan (Baru Pindah 2 Tahun Lalu)',
        badgeTh: 'ตัวเลือก 3 · ประโยคสมบูรณ์ (ย้ายมาอยู่ได้ 2 ปี)',
        tier: 'rescue',
        text: `We moved to ${ctx.city} about two years ago because the neighborhood is very peaceful and convenient.`,
        targetLang: 'en',
        hintId: `Kami pindah ke ${ctx.city} sekitar dua tahun lalu karena lingkungannya sangat tenang dan strategis.`,
        hintTh: `พวกเราย้ายมาอยู่ที่ ${ctx.city} เมื่อประมาณสองปีก่อน เพราะย่านนี้สงบและสะดวกสบายมาก`,
        contextAnchorId: 'Menceritakan alasan pindah dan kenyamanan lingkungan rumah',
      }),
    ];
  }

  // 4. Hometown Opening Question: "Where do you live, and who do you live with at home?"
  if (aiQ.includes('where do you live') || scenarioId === 'scen_en_a1_hometown') {
    return [
      buildCard({
        id: 'home_easy',
        badgeId: 'Opsi 1 · Mudah & Singkat (Tinggal Bersama Keluarga)',
        badgeTh: 'ตัวเลือก 1 · สั้นและพูดง่าย (อาศัยอยู่กับครอบครัว)',
        tier: 'easy',
        text: 'I live in Jakarta with my family. My house is quiet and comfortable.',
        targetLang: 'en',
        hintId: 'Saya tinggal di Jakarta bersama keluarga saya. Rumah saya tenang dan nyaman.',
        hintTh: 'ฉันอาศัยอยู่ที่จาการ์ตากับครอบครัว บ้านของฉันเงียบสงบและอบอุ่น',
        contextAnchorId: 'Menjawab langsung pertanyaan Partner tentang tempat tinggal & keluarga',
        wordBreakdown: [
          { word: 'I live in...', reading: 'Ai liv in', meaningId: 'Saya tinggal di...' },
          { word: 'with my family', reading: 'wit mai fe-mi-li', meaningId: 'bersama keluargaku' },
        ],
      }),
      buildCard({
        id: 'home_mission',
        badgeId: 'Opsi 2 · Natural & Kontekstual (Dekat Pusat Kota)',
        badgeTh: 'ตัวเลือก 2 · ประโยคสมบูรณ์ (ใกล้ใจกลางเมือง)',
        tier: 'mission',
        text: 'My house is in Bandung, near the city center. I live there with my parents and my brother.',
        targetLang: 'en',
        hintId: 'Rumah saya di Bandung, dekat pusat kota. Saya tinggal di sana bersama orang tua dan kakak saya.',
        hintTh: 'บ้านของฉันอยู่ที่บันดุง ใกล้ใจกลางเมือง ฉันอาศัยอยู่ที่นั่นกับพ่อแม่และพี่ชาย',
        contextAnchorId: 'Menyebutkan lokasi rumah beserta anggota keluarga di rumah',
        wordBreakdown: [
          { word: 'My house is in', reading: 'Mai haus iz in', meaningId: 'Rumah saya di' },
          { word: 'near city center', reading: 'nier si-ti sen-ter', meaningId: 'dekat pusat kota' },
        ],
      }),
      buildCard({
        id: 'home_rescue',
        badgeId: 'Opsi 3 · Lengkap & Sopan (Lingkungan Dekat Taman)',
        badgeTh: 'ตัวเลือก 3 · สุภาพและชัดเจน (แถวบ้านมีสวนสาธารณะ)',
        tier: 'rescue',
        text: 'I live in Surabaya with my parents, and there is a lovely green park near our house.',
        targetLang: 'en',
        hintId: 'Saya tinggal di Surabaya bersama orang tua saya, dan ada taman hijau yang asri di dekat rumah kami.',
        hintTh: 'ฉันอาศัยอยู่ที่สุราบายากับพ่อแม่ และมีสวนสาธารณะสีเขียวอยู่ใกล้บ้านของเรา',
        contextAnchorId: 'Menjawab tempat tinggal sekaligus mendeskripsikan sekitar rumah',
        wordBreakdown: [
          { word: 'with my parents', reading: 'wit mai pe-rents', meaningId: 'bersama orang tuaku' },
          { word: 'near our house', reading: 'nier awer haus', meaningId: 'dekat rumah kami' },
        ],
      }),
    ];
  }

  // 5. Cafe Follow-up 1: "What is your presentation topic about?" or "What are you studying at the library?"
  if (
    aiQ.includes('presentation topic') ||
    aiQ.includes('topics are you covering') ||
    aiQ.includes('studying at the library') ||
    aiQ.includes('what subject')
  ) {
    const isLibraryContext =
      aiQ.includes('library') || (lastUserText || '').toLowerCase().includes('library');
    return [
      buildCard({
        id: 'cafe_topic_1',
        badgeId: 'Opsi 1 · Mudah & Singkat (Topik Pemasaran Digital)',
        badgeTh: 'ตัวเลือก 1 · สั้นและพูดง่าย (การตลาดดิจิทัล)',
        tier: 'easy',
        text: isLibraryContext
          ? `We are studying digital marketing and preparing notes at the library.`
          : `Our presentation topic is about digital marketing and social media.`,
        targetLang: 'en',
        hintId: isLibraryContext
          ? 'Kami sedang mempelajari pemasaran digital dan menyiapkan catatan di perpustakaan.'
          : 'Topik presentasi kami adalah tentang pemasaran digital dan media sosial.',
        hintTh: 'พวกเรากำลังศึกษาเรื่องการตลาดดิจิทัลและโซเชียลมีเดีย',
        contextAnchorId: isLibraryContext
          ? `Menjawab pertanyaan Partner tentang materi yang dipelajari bersama ${ctx.companionId} di perpustakaan`
          : `Menjawab pertanyaan Partner tentang topik presentasi bersama ${ctx.companionId}`,
      }),
      buildCard({
        id: 'cafe_topic_2',
        badgeId: 'Opsi 2 · Natural & Kontekstual (Teknologi Hijau & Energi)',
        badgeTh: 'ตัวเลือก 2 · เป็นธรรมชาติ (โปรเจกต์เทคโนโลยีสีเขียว)',
        tier: 'mission',
        text: `After finishing ${ctx.drinkOrder}, ${ctx.companion} and I are working on a project about green technology and clean energy.`,
        targetLang: 'en',
        hintId: `Setelah menghabiskan ${ctx.drinkOrderId}, saya dan ${ctx.companionId} akan mengerjakan proyek tentang teknologi hijau dan energi bersih.`,
        hintTh: 'หลังจากดื่มกาแฟเสร็จ พวกเราจะทำโปรเจกต์เกี่ยวกับเทคโนโลยีสีเขียวและพลังงานสะอาด',
        contextAnchorId: `Menyambung pesanan ${ctx.drinkOrderId} dengan topik proyek bersama ${ctx.companionId}`,
      }),
      buildCard({
        id: 'cafe_topic_3',
        badgeId: 'Opsi 3 · Lengkap & Sopan (Latihan Komunikasi Bisnis)',
        badgeTh: 'ตัวเลือก 3 · ประโยคสมบูรณ์ (ฝึกการสื่อสารภาษาอังกฤษ)',
        tier: 'rescue',
        text: `We are practicing English business communication so we can speak confidently in class tomorrow.`,
        targetLang: 'en',
        hintId: `Kami sedang berlatih komunikasi bisnis Bahasa Inggris agar besok bisa berbicara dengan percaya diri di kelas.`,
        hintTh: 'พวกเรากำลังฝึกการสื่อสารภาษาอังกฤษเชิงธุรกิจเพื่อจะได้พูดอย่างมั่นใจในคลาสพรุ่งนี้',
        contextAnchorId: 'Menjelaskan tujuan belajar secara utuh dan jelas',
      }),
    ];
  }

  // 6. Cafe Follow-up 2: "When is your presentation, and how long will you practice today?" / "How long are you staying at the library?"
  if (
    aiQ.includes('when is your presentation') ||
    aiQ.includes('how long are you staying') ||
    aiQ.includes('how long will you')
  ) {
    return [
      buildCard({
        id: 'cafe_time_1',
        badgeId: 'Opsi 1 · Mudah & Singkat (Besok Pagi · Latihan 2 Jam)',
        badgeTh: 'ตัวเลือก 1 · สั้นและพูดง่าย (พรุ่งนี้เช้า · ซ้อม 2 ชั่วโมง)',
        tier: 'easy',
        text: `Our presentation is tomorrow morning, so we are practicing for two hours today.`,
        targetLang: 'en',
        hintId: `Presentasi kami diadakan besok pagi, jadi hari ini kami berlatih selama dua jam.`,
        hintTh: 'การนำเสนอของเราคือพรุ่งนี้เช้า วันนี้เราเลยจะซ้อมกันประมาณ 2 ชั่วโมง',
        contextAnchorId: `Menjawab jadwal presentasi (${ctx.studyTopicId}) dan durasi latihan`,
      }),
      buildCard({
        id: 'cafe_time_2',
        badgeId: 'Opsi 2 · Natural & Kontekstual (Jumat Depan & Siap)',
        badgeTh: 'ตัวเลือก 2 · เป็นธรรมชาติ (วันศุกร์นี้และพร้อมมาก)',
        tier: 'mission',
        text: `It is this Friday afternoon. ${ctx.companion.charAt(0).toUpperCase() + ctx.companion.slice(1)} and I will practice for three hours until our slides are ready.`,
        targetLang: 'en',
        hintId: `Jadwalnya hari Jumat sore ini. Saya dan ${ctx.companionId} akan berlatih selama tiga jam sampai materi slide kami siap.`,
        hintTh: 'นำเสนอวันศุกร์บ่ายนี้ครับ พวกเราจะซ้อมกัน 3 ชั่วโมงจนกว่าสไลด์จะพร้อม',
        contextAnchorId: `Menyambung rencana latihan bersama ${ctx.companionId}`,
      }),
      buildCard({
        id: 'cafe_time_3',
        badgeId: 'Opsi 3 · Lengkap & Sopan (Awal Minggu Depan)',
        badgeTh: 'ตัวเลือก 3 · ประโยคสมบูรณ์ (สัปดาห์หน้าและตื่นเต้นมาก)',
        tier: 'rescue',
        text: `Our presentation is next Monday, and we feel excited because we prepared many good examples.`,
        targetLang: 'en',
        hintId: `Presentasi kami hari Senin depan, dan kami merasa antusias karena sudah menyiapkan banyak contoh yang bagus.`,
        hintTh: 'งานนำเสนอคือวันจันทร์หน้า และเรารู้สึกตื่นเต้นเพราะเตรียมตัวอย่างดีๆ ไว้เยอะมาก',
        contextAnchorId: 'Menjawab waktu presentasi sekaligus perasaan saat persiapan',
      }),
    ];
  }

  // 7. Cafe Opening Question: "What would you like to drink today, and what are you doing after our coffee?"
  if (
    aiQ.includes('what would you like to drink') ||
    aiQ.includes('ordering again using') ||
    scenarioId === 'scen_en_a2_cafe'
  ) {
    return [
      buildCard({
        id: 'cafe_easy',
        badgeId: 'Opsi 1 · Mudah & Singkat (Kopi Hangat + Perpustakaan)',
        badgeTh: 'ตัวเลือก 1 · สั้นและพูดง่าย (กาแฟร้อน + ไปห้องสมุด)',
        tier: 'easy',
        text: "I'd like a hot coffee, please. After this, I am studying with my friend at the library.",
        targetLang: 'en',
        hintId: 'Saya ingin kopi hangat, tolong. Setelah ini, saya akan belajar bersama teman di perpustakaan.',
        hintTh: 'ขอกาแฟร้อนหนึ่งแก้วครับ/ค่ะ หลังจากนี้ฉันจะไปติวหนังสือกับเพื่อนที่ห้องสมุด',
        contextAnchorId: 'Memesan minuman dengan sopan & menyebutkan rencana belajar setelahnya',
      }),
      buildCard({
        id: 'cafe_mission',
        badgeId: 'Opsi 2 · Natural & Kontekstual (Iced Latte + Presentasi Tim)',
        badgeTh: 'ตัวเลือก 2 · คำตอบครบตามภารกิจ (ลาเต้เย็น + เตรียมงานนำเสนอ)',
        tier: 'mission',
        text: "I'd like an iced latte, please. After coffee, I am meeting my team to prepare our presentation.",
        targetLang: 'en',
        hintId:
          'Saya ingin es kopi susu, tolong. Setelah ngopi, saya akan bertemu tim untuk menyiapkan presentasi kami.',
        hintTh:
          'ขอลาเต้เย็นหนึ่งแก้วครับ/ค่ะ หลังดื่มกาแฟเสร็จ ฉันจะไปพบทีมเพื่อเตรียมงานนำเสนอ',
        contextAnchorId: 'Memenuhi target I would like + Present Continuous rencana sore hari',
      }),
      buildCard({
        id: 'cafe_rescue',
        badgeId: 'Opsi 3 · Lengkap & Sopan (Matcha Latte + Proyek Kampus)',
        badgeTh: 'ตัวเลือก 3 · สุภาพและชัดเจน (มัทฉะลาเต้ + ทำโปรเจกต์)',
        tier: 'rescue',
        text: 'Could I have an iced matcha latte, please? Later this afternoon, I am working on a design project.',
        targetLang: 'en',
        hintId: 'Bisakah saya memesan es matcha latte? Sore nanti, saya akan mengerjakan proyek desain.',
        hintTh: 'ขอเป็นมัทฉะลาเต้เย็นได้ไหมครับ/คะ? ช่วงบ่ายวันนี้ฉันจะทำโปรเจกต์ออกแบบต่อ',
        contextAnchorId: 'Menggunakan variasi modal sopan Could I have...?',
      }),
    ];
  }

  // 8. Trip Follow-up 1: "Which dish was your favorite?" or "Who did you go with?"
  if (
    aiQ.includes('which dish') ||
    aiQ.includes('what local food') ||
    aiQ.includes('who did you go with') ||
    aiQ.includes('what else did you do')
  ) {
    return [
      buildCard({
        id: 'trip_food_1',
        badgeId: `Opsi 1 · Mudah & Singkat (Sate & Nasi Goreng di ${ctx.tripPlace})`,
        badgeTh: `ตัวเลือก 1 · สั้นและพูดง่าย (สะเต๊ะและข้าวผัดที่ ${ctx.tripPlace})`,
        tier: 'easy',
        text: `My favorite dish in ${ctx.tripPlace} was chicken satay and warm fried rice. It was very delicious!`,
        targetLang: 'en',
        hintId: `Hidangan favorit saya di ${ctx.tripPlace} adalah sate ayam dan nasi goreng hangat. Rasanya sangat lezat!`,
        hintTh: `เมนูโปรดของฉันที่ ${ctx.tripPlace} คือสะเต๊ะไก่และข้าวผัดร้อนๆ อร่อยมากเลย!`,
        contextAnchorId: `Menjawab pertanyaan Partner tentang kuliner favorit saat di ${ctx.tripPlace}`,
      }),
      buildCard({
        id: 'trip_food_2',
        badgeId: `Opsi 2 · Natural & Kontekstual (Mie Lokal Bersama ${ctx.companionId})`,
        badgeTh: `ตัวเลือก 2 · เป็นธรรมชาติ (บะหมี่ท้องถิ่นกับครอบครัว)`,
        tier: 'mission',
        text: `I went to the night market in ${ctx.tripPlace} with ${ctx.companion}, and we loved the spicy local noodles and hot tea.`,
        targetLang: 'en',
        hintId: `Saya pergi ke pasar malam di ${ctx.tripPlace} bersama ${ctx.companionId}, dan kami sangat menyukai mie lokal pedas serta teh hangat.`,
        hintTh: `ฉันไปตลาดกลางคืนที่ ${ctx.tripPlace} และชอบบะหมี่ท้องถิ่นรสเผ็ดกับชาร้อนมาก`,
        contextAnchorId: `Menyambung cerita liburanmu di ${ctx.tripPlace} bersama ${ctx.companionId}`,
      }),
      buildCard({
        id: 'trip_food_3',
        badgeId: 'Opsi 3 · Lengkap & Sopan (Kopi Pegunungan & Jajanan)',
        badgeTh: 'ตัวเลือก 3 · ประโยคสมบูรณ์ (กาแฟและขนมท้องถิ่น)',
        tier: 'rescue',
        text: `We also visited a scenic cafe in ${ctx.tripPlace} and tried roasted corn while enjoying the cool mountain air.`,
        targetLang: 'en',
        hintId: `Kami juga mengunjungi kafe berpemandangan indah di ${ctx.tripPlace} dan mencoba jagung bakar sambil menikmati udara pegunungan yang sejuk.`,
        hintTh: `พวกเราแวะคาเฟ่วิวสวยใน ${ctx.tripPlace} และลองชิมข้าวโพดปิ้งท่ามกลางอากาศเย็นสบาย`,
        contextAnchorId: 'Menceritakan pengalaman tambahan selama liburan dengan Past Simple',
      }),
    ];
  }

  // 9. Trip Follow-up 2: "Would you like to visit there again on your next holiday?"
  if (aiQ.includes('visit') && (aiQ.includes('again') || aiQ.includes('next holiday'))) {
    return [
      buildCard({
        id: 'trip_again_1',
        badgeId: `Opsi 1 · Mudah & Singkat (Ingin ke ${ctx.tripPlace} Lagi)`,
        badgeTh: `ตัวเลือก 1 · สั้นและพูดง่าย (อยากกลับไป ${ctx.tripPlace} อีก)`,
        tier: 'easy',
        text: `Yes, I would love to visit ${ctx.tripPlace} again with ${ctx.companion} next holiday!`,
        targetLang: 'en',
        hintId: `Ya, saya sangat ingin berkunjung ke ${ctx.tripPlace} lagi bersama ${ctx.companionId} pada liburan berikutnya!`,
        hintTh: `ใช่ ฉันอยากกลับไปเที่ยวที่ ${ctx.tripPlace} อีกครั้งในวันหยุดหน้าแน่นอน!`,
        contextAnchorId: `Menjawab pertanyaan Partner tentang rencana berkunjung kembali ke ${ctx.tripPlace}`,
      }),
      buildCard({
        id: 'trip_again_2',
        badgeId: 'Opsi 2 · Natural & Kontekstual (Eksplorasi Tempat Baru)',
        badgeTh: 'ตัวเลือก 2 · เป็นธรรมชาติ (อยากไปสำรวจที่ใหม่ๆ)',
        tier: 'mission',
        text: `I loved ${ctx.tripPlace}, and next holiday we also want to explore Yogyakarta and try traditional food there.`,
        targetLang: 'en',
        hintId: `Saya sangat menyukai ${ctx.tripPlace}, dan pada liburan berikutnya kami juga ingin menjelajahi Yogyakarta serta mencicipi kuliner tradisional di sana.`,
        hintTh: `ฉันชอบ ${ctx.tripPlace} มาก และวันหยุดหน้าพวกเราก็อยากลองไปเที่ยวยอกยาการ์ตาด้วย`,
        contextAnchorId: 'Membandingkan pengalaman lalu dengan rencana liburan berikutnya',
      }),
      buildCard({
        id: 'trip_again_3',
        badgeId: 'Opsi 3 · Lengkap & Sopan (Rekomendasi untuk Teman)',
        badgeTh: 'ตัวเลือก 3 · ประโยคสมบูรณ์ (แนะนำให้เพื่อนไปเที่ยว)',
        tier: 'rescue',
        text: `Definitely! We had such a great time in ${ctx.tripPlace} that I already recommended it to all my friends.`,
        targetLang: 'en',
        hintId: `Tentu saja! Kami merasakan pengalaman yang begitu menyenangkan di ${ctx.tripPlace} sampai saya sudah merekomendasikannya kepada semua teman saya.`,
        hintTh: `แน่นอน! พวกเรามีความสุขที่ ${ctx.tripPlace} มากจนฉันแนะนำให้เพื่อนๆ ทุกคนไปเที่ยวตามแล้ว`,
        contextAnchorId: 'Menutup cerita perjalanan akhir pekan dengan antusias',
      }),
    ];
  }

  // 10. Trip Opening Question: "Where did you go, and what was the best part of your weekend?"
  if (
    aiQ.includes('where did you go') ||
    aiQ.includes('short trip last weekend') ||
    scenarioId === 'scen_en_a2_past_trip'
  ) {
    return [
      buildCard({
        id: 'trip_easy',
        badgeId: 'Opsi 1 · Mudah & Singkat (Ke Yogyakarta Bersama Keluarga)',
        badgeTh: 'ตัวเลือก 1 · สั้นและพูดง่าย (ไปยอกยาการ์ตากับครอบครัว)',
        tier: 'easy',
        text: 'Last weekend, I went to Yogyakarta with my family and ate delicious noodles.',
        targetLang: 'en',
        hintId: 'Akhir pekan lalu, saya pergi ke Yogyakarta bersama keluarga dan makan mie yang lezat.',
        hintTh: 'สุดสัปดาห์ที่แล้ว ฉันไปยอกยาการ์ตากับครอบครัวและกินบะหมี่แสนอร่อย',
        contextAnchorId: 'Menjawab tujuan liburan dan aktivitas menggunakan Past Simple (went, ate)',
      }),
      buildCard({
        id: 'trip_mission',
        badgeId: 'Opsi 2 · Natural & Kontekstual (Ke Bandung & Foto Gunung)',
        badgeTh: 'ตัวเลือก 2 · คำตอบครบตามภารกิจ (ไปบันดุงและถ่ายรูปภูเขา)',
        tier: 'mission',
        text: 'Last weekend I went to Bandung with my brother. We ate local street food and took photos of the mountains.',
        targetLang: 'en',
        hintId:
          'Akhir pekan lalu saya pergi ke Bandung bersama kakak saya. Kami makan jajanan lokal dan memotret gunung.',
        hintTh:
          'สุดสัปดาห์ก่อนฉันไปบันดุงกับพี่ชาย เราทานสตรีทฟู้ดท้องถิ่นและถ่ายรูปภูเขา',
        contextAnchorId: 'Menggunakan rangkaian kata kerja lampau tak beraturan (went, ate, took)',
      }),
      buildCard({
        id: 'trip_rescue',
        badgeId: 'Opsi 3 · Lengkap & Sopan (Pantai Bali & Matahari Terbenam)',
        badgeTh: 'ตัวเลือก 3 · ประโยคสมบูรณ์ (ไปเที่ยวทะเลบาหลี)',
        tier: 'rescue',
        text: 'Last weekend I visited Bali with my best friend, and the best part was watching the sunset at the beach.',
        targetLang: 'en',
        hintId:
          'Akhir pekan lalu saya mengunjungi Bali bersama sahabat saya, dan bagian terbaiknya adalah menikmati matahari terbenam di pantai.',
        hintTh:
          'สุดสัปดาห์ก่อนฉันไปเที่ยวบาหลีกับเพื่อนสนิท และส่วนที่ประทับใจที่สุดคือการดูพระอาทิตย์ตกริมชายหาด',
        contextAnchorId: 'Menjawab langsung ke mana pergi dan apa bagian paling berkesan (the best part)',
      }),
    ];
  }

  // 11. IELTS / B1 Remote Work Follow-up & Opening
  if (
    aiQ.includes('remote work') ||
    aiQ.includes('hybrid') ||
    aiQ.includes('regulate') ||
    aiQ.includes('feel more connected') ||
    scenarioId.includes('ielts')
  ) {
    if (
      aiQ.includes('hybrid') ||
      aiQ.includes('regulate') ||
      aiQ.includes('feel more connected') ||
      hasPreviousUserTurn
    ) {
      return [
        buildCard({
          id: 'ielts_f1',
          badgeId: 'Opsi 1 · Mudah & Jelas (Dukung Jadwal Kerja Hibrida)',
          badgeTh: 'ตัวเลือก 1 · ชัดเจนและกระชับ (สนับสนุนการทำงานแบบไฮบริด)',
          tier: 'easy',
          text: 'I believe companies should allow hybrid schedules because they balance flexibility and teamwork.',
          targetLang: 'en',
          hintId:
            'Saya percaya perusahaan sebaiknya menerapkan jadwal hibrida karena dapat menyeimbangkan fleksibilitas dan kerja sama tim.',
          hintTh:
            'ฉันเชื่อว่าบริษัทควรใช้ตารางงานแบบไฮบริด เพราะช่วยสร้างสมดุลระหว่างความยืดหยุ่นและการทำงานเป็นทีม',
          contextAnchorId: 'Menjawab pertanyaan tindak lanjut Mentor tentang kebijakan kerja masa depan',
        }),
        buildCard({
          id: 'ielts_f2',
          badgeId: 'Opsi 2 · Natural & Kontekstual (Klausa Kontras B1/B2)',
          badgeTh: 'ตัวเลือก 2 · เป็นธรรมชาติ (ใช้คำเชื่อมเปรียบเทียบระดับ B1/B2)',
          tier: 'mission',
          text: 'Although working from home saves commuting time, meeting at the office twice a week keeps the team connected.',
          targetLang: 'en',
          hintId:
            'Meskipun bekerja dari rumah menghemat waktu perjalanan, bertemu di kantor dua kali seminggu menjaga tim tetap terhubung.',
          hintTh:
            'แม้ว่าการทำงานจากบ้านจะช่วยประหยัดเวลาเดินทาง แต่การเข้าออฟฟิศสัปดาห์ละสองครั้งช่วยให้ทีมเชื่อมโยงกันได้ดี',
          contextAnchorId: 'Menggunakan struktur Although... untuk memberikan solusi seimbang',
        }),
        buildCard({
          id: 'ielts_f3',
          badgeId: 'Opsi 3 · Lengkap & Sopan (Aturan Jam Kerja Sehat)',
          badgeTh: 'ตัวเลือก 3 · ประโยคสมบูรณ์ (กำหนดชั่วโมงทำงานที่ชัดเจน)',
          tier: 'rescue',
          text: 'Furthermore, companies should respect clear working hours so employees can maintain a healthy work-life balance.',
          targetLang: 'en',
          hintId:
            'Selain itu, perusahaan perlu menghormati jam kerja yang jelas agar karyawan dapat menjaga keseimbangan hidup dan pekerjaan.',
          hintTh:
            'นอกจากนี้ บริษัทควรเคารพเวลาทำงานที่ชัดเจน เพื่อให้พนักงานรักษาสมดุลชีวิตและการทำงานได้',
          contextAnchorId: 'Menambahkan argumen lanjutan dengan kata hubung Furthermore',
        }),
      ];
    }

    return [
      buildCard({
        id: 'ielts_open_1',
        badgeId: 'Opsi 1 · Mudah & Singkat (Hemat Waktu Perjalanan)',
        badgeTh: 'ตัวเลือก 1 · สั้นและพูดง่าย (ประหยัดเวลาเดินทาง)',
        tier: 'easy',
        text: 'I think remote work increases productivity because employees save commuting time every day.',
        targetLang: 'en',
        hintId:
          'Menurut saya kerja jarak jauh meningkatkan produktivitas karena karyawan dapat menghemat waktu perjalanan setiap hari.',
        hintTh:
          'ฉันคิดว่าการทำงานทางไกลช่วยเพิ่มประสิทธิภาพ เพราะพนักงานประหยัดเวลาเดินทางในทุกๆ วัน',
        contextAnchorId: 'Menjawab pertanyaan Partner tentang dampak kerja jarak jauh terhadap produktivitas',
      }),
      buildCard({
        id: 'ielts_open_2',
        badgeId: 'Opsi 2 · Natural & Kontekstual (Klausa Although Lengkap)',
        badgeTh: 'ตัวเลือก 2 · คำตอบครบตามภารกิจ (ใช้โครงสร้าง Although)',
        tier: 'mission',
        text: 'Although working from home is convenient because it saves time, it can reduce team collaboration.',
        targetLang: 'en',
        hintId:
          'Meskipun bekerja dari rumah praktis karena menghemat waktu, hal itu dapat mengurangi kolaborasi tim.',
        hintTh:
          'แม้ว่าการทำงานจากบ้านจะสะดวกเพราะประหยัดเวลา แต่ก็อาจลดความร่วมมือภายในทีมลงได้',
        contextAnchorId: 'Membandingkan manfaat dan kelemahan kerja jarak jauh secara seimbang',
      }),
      buildCard({
        id: 'ielts_open_3',
        badgeId: 'Opsi 3 · Lengkap & Sopan (On the other hand...)',
        badgeTh: 'ตัวเลือก 3 · ประโยคสมบูรณ์ (ใช้ On the other hand)',
        tier: 'rescue',
        text: 'Remote work helps people focus quietly at home. On the other hand, new team members need direct guidance.',
        targetLang: 'en',
        hintId:
          'Kerja jarak jauh membantu orang fokus dengan tenang di rumah. Di sisi lain, anggota tim baru membutuhkan bimbingan langsung.',
        hintTh:
          'การทำงานทางไกลช่วยให้มีสมาธิที่บ้าน ในทางกลับกัน พนักงานใหม่ยังต้องการคำแนะนำอย่างใกล้ชิด',
        contextAnchorId: 'Menggunakan penanda wacana On the other hand untuk opini B1',
      }),
    ];
  }

  // 12. Universal Real-Time Question Fallback (handles ANY spontaneous live AI question!)
  const cleanQuestion = rawAiText.trim() || 'Could you tell me more about that?';
  return [
    buildCard({
      id: 'univ_live_1',
      badgeId: 'Opsi 1 · Mudah & Singkat (Jawab Langsung)',
      badgeTh: 'ตัวเลือก 1 · สั้นและพูดง่าย (ตอบตรงคำถาม)',
      tier: 'easy',
      text: `Yes, I really enjoy doing that in ${ctx.city} with ${ctx.companion}.`,
      targetLang: 'en',
      hintId: `Ya, saya sangat senang melakukan hal itu di ${ctx.city} bersama ${ctx.companionId}.`,
      hintTh: `ใช่ ฉันชอบทำสิ่งนั้นใน ${ctx.city} มากเลย`,
      contextAnchorId: `Menjawab langsung pertanyaan live Mentor: "${cleanQuestion.slice(0, 60)}"`,
    }),
    buildCard({
      id: 'univ_live_2',
      badgeId: 'Opsi 2 · Natural & Kontekstual (Sesuai Jawabanmu Tadi)',
      badgeTh: 'ตัวเลือก 2 · เป็นธรรมชาติ (เชื่อมโยงกับคำตอบก่อนหน้า)',
      tier: 'mission',
      text: `In my experience, spending time with ${ctx.companion} on weekends is always fun and relaxing.`,
      targetLang: 'en',
      hintId: `Menurut pengalaman saya, menghabiskan waktu bersama ${ctx.companionId} di akhir pekan selalu menyenangkan dan menenangkan.`,
      hintTh: `จากประสบการณ์ของฉัน การใช้เวลาร่วมกันในวันหยุดสุดสัปดาห์สนุกและผ่อนคลายเสมอ`,
      contextAnchorId: `Melanjutkan percakapan berdasarkan konteks jawabanmu sebelumnya`,
    }),
    buildCard({
      id: 'univ_live_3',
      badgeId: 'Opsi 3 · Lengkap & Sopan (Tanya Balik ke Partner)',
      badgeTh: 'ตัวเลือก 3 · สุภาพและสมบูรณ์ (ถามกลับอย่างเป็นธรรมชาติ)',
      tier: 'rescue',
      text: `I usually do that twice a week. What do you recommend I try next time?`,
      targetLang: 'en',
      hintId: `Saya biasanya melakukan itu dua kali seminggu. Apa yang kamu sarankan untuk saya coba lain kali?`,
      hintTh: `ปกติฉันทำแบบนั้นสัปดาห์ละสองครั้ง ครั้งหน้าคุณแนะนำให้ฉันลองอะไรดีครับ/คะ?`,
      contextAnchorId: 'Menjawab sekaligus menjaga percakapan dua arah tetap hidup',
    }),
  ];
}
