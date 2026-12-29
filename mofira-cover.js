/* Story-aware, consistent editorial cover illustrations for Mofira Dokkai. */
(function attachMofiraCoverRenderer(root) {
  'use strict';

  const PALETTES = [
    { sky: '#1D281F', far: '#3F6348', mid: '#8A9A79', ground: '#B7B3A5', paper: '#F1EFE6', ink: '#141B16', accent: '#B98F52' },
    { sky: '#26312A', far: '#3C5943', mid: '#829782', ground: '#AAB5A8', paper: '#E9E5D8', ink: '#141B16', accent: '#B98F52' },
    { sky: '#2B3028', far: '#465B45', mid: '#87977A', ground: '#B4B79A', paper: '#E8E1CE', ink: '#141B16', accent: '#B98F52' },
    { sky: '#24312B', far: '#405644', mid: '#8A9A79', ground: '#B8C5B8', paper: '#F1EFE6', ink: '#0B100D', accent: '#B98F52' },
    { sky: '#2D352C', far: '#657957', mid: '#91A091', ground: '#D6D1C1', paper: '#E7E8DB', ink: '#141B16', accent: '#B98F52' },
    { sky: '#26312A', far: '#3B5140', mid: '#7F927F', ground: '#B7B3A5', paper: '#E8E9DF', ink: '#0B100D', accent: '#B98F52' }
  ];

  const SUBJECT_LABELS = { gift: 'hadiah dan keluarga', hospital: 'rumah sakit', school: 'sekolah', letter: 'surat', rain: 'suasana hujan', snow: 'musim dingin', station: 'stasiun dan kereta', calendar: 'kalender dan jadwal', bookshop: 'buku dan perpustakaan', memory: 'foto dan kenangan', festival: 'festival', flower: 'taman dan bunga', river: 'sungai dan ikan', mountain: 'perjalanan gunung', shop: 'toko dan belanja', workplace: 'tempat kerja', cafe: 'kafe', urban: 'kehidupan kota', mystery: 'misteri', village: 'desa', counting: 'menghitung bunga di taman', errand: 'belanja kecil dari rumah', directions: 'petunjuk arah', map: 'peta perjalanan', snowletter: 'surat pada musim dingin', rainbow: 'langit setelah hujan', presentation: 'presentasi di sekolah', backpack: 'barang tertinggal', classroom: 'ruang kelas', booktown: 'kota dalam buku', shopdialog: 'percakapan di toko', stationmeeting: 'janji di stasiun', kitchen: 'memasak di rumah', sunrise: 'pagi hari', hobby: 'hobi dan minat', nightwalk: 'jalan malam', rest: 'istirahat di taman', bus: 'perjalanan bus', wallet: 'dompet hilang', strength: 'latihan dan ketekunan', meeting: 'waktu pertemuan', speech: 'percakapan dan perasaan', planner: 'rencana belajar', rainwindow: 'hari hujan di rumah', siblings: 'kakak dan adik', bedroom: 'kamar pribadi', path: 'jalan pilihan', oldhouse: 'rumah lama', music: 'pertunjukan musik', camera: 'fotografi', cinema: 'bioskop', museum: 'museum seni', vegetable: 'sayuran di pasar', farm: 'kehidupan pertanian', weather: 'ramalan cuaca', lunch: 'makan siang bersama', snowhome: 'rumah saat turun salju', notebook: 'catatan kanji', tutor: 'belajar bersama', exam: 'persiapan ujian', laboratory: 'laboratorium', graduation: 'kelulusan', medicine: 'penggunaan obat', factory: 'pabrik', microscope: 'penelitian', recovery: 'kembali pulih', walking: 'berjalan kaki', crossroad: 'persimpangan jalan', parcel: 'paket kiriman', laundry: 'mencuci pakaian', market: 'pasar', building: 'bangunan bersejarah', festivalwork: 'persiapan acara', room: 'ruang dan perabot', destination: 'tempat tujuan' };

  // Title-first mapping prevents generic paragraph vocabulary (for example "school",
  // "letter" or "station") from overriding the actual story concept.
  const CHAPTER_TITLE_RULES = [
    // Serial story chapter subjects are more specific than their series title/genre.
    ['letter', /青い紙|手紙の理由|青い手紙の最後|短いメッセージ|書いた人の名前/],
    ['mystery', /三人目の人/],
    ['counting', /小さな数字/], ['river', /川の近く|海へ行く道/], ['mystery', /見つけた手がかり|知らない名前/],
    ['bookshop', /古い店/], ['memory', /写真の裏|祖父の記憶|帰ってきた日/], ['meeting', /待ち合わせ|待っていた人|約束の意味|新しい約束/],
    ['parcel', /もう一つの箱/], ['flower', /最後の場所/], ['notebook', /忘れ物のノート|最初のページ|最後のページ|ノートを返す|次のノート/],
    ['rain', /赤いかさ|雨の土曜日/], ['calendar', /毎日の時間|会う日を決める|予定を立てる|変わった予定/],
    ['station', /昔の駅員|空いた席|新しい駅と古い記憶/], ['speech', /聞いてみる|言えなかったこと|正直な話/],
    ['family', /新しい友だち/], ['destination', /夏のはじめ|夏の終わり/], ['letter', /知らない名前/]
  ];

  const TITLE_RULES = [
    // Standard reading titles; evaluated after serial chapter titles.
    ['letter', /青い紙|手紙の理由|青い手紙|短いメッセージ|書いた人の名前/],
    ['counting', /小さな数字/], ['river', /川の近く|海へ行く道|夏の終わり/],
    ['mystery', /見つけた手がかり|知らない名前|三人目の人/],
    ['shop', /古い店|店の人/], ['memory', /写真の裏|祖父の記憶/], ['meeting', /待ち合わせ|待っていた人|約束の意味/],
    ['parcel', /もう一つの箱/], ['destination', /最後の場所|帰ってきた日/],
    ['notebook', /忘れ物のノート|最後のページ|ノートを返す|次のノート/],
    ['bookshop', /最初のページ/], ['rain', /赤いかさ|雨の土曜日/], ['calendar', /毎日の時間|会う日を決める|予定を立てる|変わった予定/],
    ['station', /昔の駅員|空いた席|新しい駅と古い記憶/], ['speech', /聞いてみる|言えなかったこと|正直な話/],
    ['family', /新しい友だち|変わった予定/], ['planner', /夏のはじめ|夏の約束/],
    ['festival', /夏の終わり|夏のはじめ/],
    ['gift', /母へのプレゼント/], ['river', /川の小さな発見/], ['counting', /数をかぞえる日/], ['mountain', /山への小さな旅/], ['errand', /初めてのおつかい/],
    ['festival', /春の小さな祭り/], ['rain', /雨の日の約束/], ['calendar', /カレンダーのしるし/], ['directions', /道をたずねた日/], ['snowletter', /冬の朝の手紙/],
    ['classroom', /新しい教室/], ['map', /右と左の地図/], ['rainbow', /雨の後の空/], ['presentation', /はじめての発表/], ['backpack', /友だちの忘れ物/],
    ['letter', /返事のない手紙/], ['booktown', /本の中の町/], ['shopdialog', /店での小さな会話/], ['stationmeeting', /聞き間違えた約束/], ['kitchen', /夕食を作る時間/],
    ['sunrise', /早起きした朝/], ['hobby', /好きなものを見つける/], ['nightwalk', /夜の帰り道/], ['rest', /忙しい日の休み方/], ['memory', /古い写真の話/],
    ['station', /駅で見つけた親切/], ['shop', /町の小さな店/], ['hospital', /病院へ行く日/], ['bus', /村と町のちがい/], ['wallet', /なくした財布/],
    ['strength', /強くなるまで/], ['meeting', /待ち合わせの時間/], ['speech', /気持ちを言葉にする/], ['planner', /勉強の予定を立てる/], ['rainwindow', /できない日もある/],
    ['family', /家族の新しい習慣/], ['siblings', /兄と妹の約束/], ['bedroom', /自分の部屋を作る/], ['path', /私が選んだ道/], ['oldhouse', /古い家の思い出/],
    ['music', /初めての小さなライブ|歌を忘れた日/], ['camera', /一枚の写真/], ['cinema', /映画の後の会話/], ['museum', /絵の中の町/],
    ['vegetable', /野菜を選ぶ理由/], ['farm', /農場の一日/], ['weather', /天気予報を信じる/], ['lunch', /昼ご飯を分ける/], ['snowhome', /雪の日の小さな計画/],
    ['notebook', /漢字のノート/], ['tutor', /教えることで分かる/], ['exam', /試験の前の日/], ['laboratory', /研究室の小さな発見/], ['graduation', /卒業式の日の言葉/],
    ['hospital', /医者の説明を聞く/], ['medicine', /薬を正しく使う/], ['factory', /工場の一日/], ['microscope', /研究者のメモ/], ['recovery', /笑顔を取り戻す日/],
    ['walking', /いつもの道を歩く/], ['crossroad', /止まって考える/], ['parcel', /届いた荷物/], ['laundry', /洗濯の小さな失敗/], ['urban', /町をゆっくり歩く/],
    ['market', /市場の一日/], ['building', /古い建物を守る/], ['festivalwork', /祭りの会場を作る/], ['room', /部屋の使い方/], ['destination', /有名ではない場所/]
  ];

  const RULES = [
    ['gift', /プレゼント|贈り物|誕生日|母への|父への|hadiah|ulang tahun|memberi hadiah/i],
    ['hospital', /病院|医者|診察|薬局|薬|患者|病気|rumah sakit|dokter|obat|pasien|klinik/i],
    ['school', /学校|教室|授業|先生|生徒|発表|宿題|試験|kelas|sekolah|guru|murid|ujian|presentasi/i],
    ['letter', /手紙|封筒|郵便|返事|便せん|青い紙|メッセージ|surat|surat biru|amplop|pos|pesan|balasan/i],
    ['rain', /雨|傘|かさ|水たまり|雨の日|hujan|payung|genangan/i],
    ['snow', /雪|冬|雪だるま|手袋|吹雪|salju|musim dingin|sarung tangan/i],
    ['station', /駅|電車|列車|切符|改札|ホーム|汽車|stasiun|kereta|tiket|peron/i],
    ['calendar', /カレンダー|予定表|日付|スケジュール|kalender|jadwal|tanggal|agenda/i],
    ['bookshop', /図書館|本屋|本棚|本を|読書|ノート|辞書|perpustakaan|toko buku|rak buku|buku|catatan/i],
    ['memory', /写真|アルバム|思い出|昔の|記憶|写真館|foto|album|kenangan|masa lalu/i],
    ['festival', /祭り|祭|花火|屋台|提灯|神社|お祝い|festival|perayaan|kembang api|lampion/i],
    ['flower', /花|桜|庭|植物|種|花壇|草|bunga|taman|tanaman|kebun|benih/i],
    ['river', /川|魚|水辺|橋|釣り|湖|海|船|浜|sungai|ikan|danau|laut|kapal|pantai|memancing/i],
    ['mountain', /山|森|登山|ハイキング|地図|旅|旅行|道|山道|gunung|hutan|mendaki|perjalanan|peta|jalur/i],
    ['cafe', /喫茶店|カフェ|レストラン|食堂|料理|食事|コーヒー|kopi|kafe|restoran|makan|masakan/i],
    ['shop', /店|商店|市場|買う|買い|おつかい|パン|八百屋|店員|レジ|toko|pasar|membeli|roti|penjual|kasir|belanja/i],
    ['workplace', /会社|仕事|工場|職場|会議|働|事務所|perusahaan|pekerjaan|pabrik|kantor|rapat|bekerja/i],
    ['family', /家族|母|父|祖父|祖母|兄|妹|姉|弟|家|home|keluarga|ibu|ayah|kakek|nenek|rumah/i],
    ['urban', /町|都会|商店街|交差点|バス|道路|town|city|kota|jalan|bus|perempatan/i]
  ];

  function hash(value) {
    let result = 2166136261;
    for (const char of String(value || '')) {
      result ^= char.codePointAt(0);
      result = Math.imul(result, 16777619);
    }
    return result >>> 0;
  }

  function storyText(item) {
    const paragraphs = Array.isArray(item?.paragraphs) ? item.paragraphs.slice(0, 8) : [];
    return [item?.title, item?.titleId, item?.baseTitle, item?.topic, item?.genre, item?.seriesTitle, item?.seriesSubtitle,
      ...paragraphs.flatMap(paragraph => [paragraph?.jp, paragraph?.id])]
      .filter(Boolean).join(' ');
  }

  function secondaryHash(value) {
    let result = 0x9e3779b9;
    for (const char of String(value || '')) {
      result ^= char.codePointAt(0);
      result = Math.imul(result, 0x85ebca6b);
      result ^= result >>> 13;
    }
    return result >>> 0;
  }

  function classify(item) {
    // Prefer the actual reading/chapter title. A serial title such as 青い手紙
    // must never override a chapter about a river, notebook, reunion, etc.
    const chapterTitle = String(item?.baseTitle || '').trim();
    if (chapterTitle) for (const [key, pattern] of CHAPTER_TITLE_RULES) if (pattern.test(chapterTitle)) return key;
    const titleCandidates = [item?.titleId, item?.title].filter(Boolean).map(value => String(value));
    for (const candidate of titleCandidates) {
      for (const [key, pattern] of CHAPTER_TITLE_RULES) if (pattern.test(candidate)) return key;
      for (const [key, pattern] of TITLE_RULES) if (pattern.test(candidate)) return key;
    }
    const titleId = String(item?.titleId || '').toLowerCase();
    const topic = String(item?.topic || '').toLowerCase();
    const genre = String(item?.genre || '').toLowerCase();
    const text = storyText(item);
    // Story content wins over broad genre labels; serials often have mixed genres.
    for (const [key, pattern] of RULES) if (pattern.test(text)) return key;
    if (/mystery|misteri|detektif|rahasia/.test(`${titleId} ${topic} ${genre}`)) return 'mystery';
    if (/travel|adventure|petualangan|perjalanan/.test(`${titleId} ${topic} ${genre}`)) return 'mountain';
    if (/school|sekolah|kelas/.test(`${titleId} ${topic} ${genre}`)) return 'school';
    if (/nature|alam|lingkungan/.test(`${titleId} ${topic} ${genre}`)) return 'flower';
    return 'village';
  }

  function drawSubject(key, p, variant) {
    const { far, mid, ground, paper, ink, accent } = p;
    const shift = (variant % 5) * 12;
    const scenes = {
      gift: `<g transform="translate(${300 + shift} 245)"><path d="M-145 105V-20L0-105 145-20V105Z" fill="${paper}"/><path d="M-158-20H158V15H-158Z" fill="${accent}"/><path d="M-24-20Q-115-125-106-65Q-96-25-24-20Q18-128 78-94Q105-55 24-20" fill="none" stroke="${ink}" stroke-width="15" stroke-linecap="round"/><path d="M-72 18V105M72 18V105" stroke="${ink}" stroke-width="9" opacity=".55"/><path d="M-176 120H176" stroke="${ink}" stroke-width="8" stroke-linecap="round"/></g><g fill="${accent}"><circle cx="540" cy="330" r="28"/><circle cx="565" cy="300" r="22"/><circle cx="590" cy="333" r="25"/></g>`,
      hospital: `<g transform="translate(375 230)"><path d="M-180 145V-45H-80V-115H80V-45H180V145Z" fill="${paper}"/><path d="M-75-45V-112H75V-45" fill="${mid}"/><rect x="-28" y="-85" width="56" height="110" rx="7" fill="${ink}"/><rect x="-82" y="-30" width="164" height="42" rx="7" fill="${ink}"/><g fill="${far}"><rect x="-138" y="8" width="38" height="50"/><rect x="100" y="8" width="38" height="50"/></g><rect x="-35" y="65" width="70" height="80" fill="${accent}"/></g>`,
      school: `<g transform="translate(370 250)"><path d="M-205 118V-12L0-125 205-12V118Z" fill="${paper}"/><path d="M-230-5L0-140 230-5" fill="none" stroke="${ink}" stroke-width="18" stroke-linejoin="round"/><rect x="-112" y="-22" width="224" height="108" rx="8" fill="${far}"/><path d="M-82 12H82M-82 42H45" stroke="${paper}" stroke-width="7" opacity=".8"/><rect x="-45" y="86" width="90" height="70" fill="${accent}"/><g fill="${mid}"><rect x="-176" y="20" width="42" height="47"/><rect x="134" y="20" width="42" height="47"/></g></g><g fill="${ink}"><path d="M100 420H270V440H100Z"/><path d="M450 420H610V440H450Z"/></g>`,
      letter: `<g transform="translate(355 245) rotate(-7)"><rect x="-175" y="-135" width="350" height="265" rx="14" fill="${paper}" stroke="${ink}" stroke-width="9"/><path d="M-170-120L0 18 170-120" fill="none" stroke="${accent}" stroke-width="12"/><path d="M-170 120L-18-12M170 120L18-12" fill="none" stroke="${ink}" stroke-width="8" opacity=".55"/><circle cx="0" cy="8" r="28" fill="${accent}"/><path d="M-17 8H17M0-9V25" stroke="${paper}" stroke-width="7" stroke-linecap="round"/></g><g fill="${mid}"><path d="M80 370H190V450H80Z"/><path d="M530 360H625V450H530Z"/></g>`,
      station: `<g transform="translate(370 280)"><path d="M-250 65H250V120H-250Z" fill="${ink}"/><path d="M-205-88Q-205-135-150-135H150Q205-135 205-88V55H-205Z" fill="${paper}" stroke="${ink}" stroke-width="10"/><path d="M-170-85H170V-30H-170Z" fill="${far}"/><g fill="${mid}"><rect x="-164" y="-14" width="65" height="52" rx="5"/><rect x="-35" y="-14" width="65" height="52" rx="5"/><rect x="94" y="-14" width="65" height="52" rx="5"/></g><path d="M-230 130H230M-220 150H220" stroke="${accent}" stroke-width="9" stroke-linecap="round"/><circle cx="-145" cy="75" r="24" fill="${accent}"/><circle cx="145" cy="75" r="24" fill="${accent}"/></g>`,
      calendar: `<g transform="translate(365 255) rotate(-4)"><rect x="-165" y="-150" width="330" height="300" rx="14" fill="${paper}" stroke="${ink}" stroke-width="10"/><path d="M-165-80H165" stroke="${accent}" stroke-width="35"/><path d="M-95-175V-110M95-175V-110" stroke="${ink}" stroke-width="15" stroke-linecap="round"/><g fill="${far}">${Array.from({length:12},(_,i)=>`<rect x="${-115+(i%4)*77}" y="${-45+Math.floor(i/4)*68}" width="36" height="32" rx="5"/>`).join('')}</g><rect x="30" y="20" width="40" height="40" rx="7" fill="${accent}"/></g>`,
      bookshop: `<g transform="translate(365 245)"><rect x="-210" y="-135" width="420" height="275" rx="10" fill="${ink}"/><path d="M-180-95H180M-180-5H180M-180 85H180" stroke="${paper}" stroke-width="11" opacity=".75"/><g>${Array.from({length:14},(_,i)=>{const x=-168+(i%7)*48,y=-123+Math.floor(i/7)*92;const w=30+(i%3)*4;return `<rect x="${x}" y="${y}" width="${w}" height="75" rx="4" fill="${[paper,accent,mid,far][i%4]}" stroke="${ink}" stroke-width="3"/>`;}).join('')}</g><rect x="-235" y="145" width="470" height="24" rx="10" fill="${accent}"/></g>`,
      memory: `<g transform="translate(365 240) rotate(4)"><rect x="-180" y="-145" width="360" height="285" rx="10" fill="${accent}"/><rect x="-155" y="-120" width="310" height="235" fill="${paper}"/><rect x="-132" y="-98" width="264" height="175" fill="${far}"/><path d="M-132 50L-55-12 8 40 62-5 132 50V77H-132Z" fill="${ink}"/><circle cx="70" cy="-48" r="28" fill="${paper}"/><path d="M-110 110H110" stroke="${ink}" stroke-width="8" stroke-linecap="round"/></g>`,
      rain: `<g transform="translate(365 245)"><path d="M-185 0Q-160-145 0-150Q160-145 185 0Q125-48 65 0Q0-48-65 0Q-125-48-185 0Z" fill="${accent}" stroke="${ink}" stroke-width="10"/><path d="M0 0V150Q0 190 38 176" fill="none" stroke="${ink}" stroke-width="13" stroke-linecap="round"/><g stroke="${paper}" stroke-width="10" stroke-linecap="round"><path d="M-120 45L-138 82M-35 65L-50 105M55 55L42 94M135 40L122 78"/></g><path d="M-220 190Q-100 150 0 190T220 190" fill="none" stroke="${mid}" stroke-width="18"/></g>`,
      snow: `<g fill="${paper}" opacity=".92"><path d="M0 340L170 115 325 340 460 150 720 365V500H0Z"/><path d="M0 390L190 250 355 395 520 235 720 405V500H0Z" fill="${far}"/><path d="M330 405L390 315 442 405Z" fill="${accent}"/></g><g stroke="${ink}" stroke-width="8" stroke-linecap="round"><path d="M100 130V180M75 155H125M82 137L118 173M118 137L82 173"/><path d="M580 95V145M555 120H605M562 102L598 138M598 102L562 138"/></g>`,
      festival: `<g fill="${accent}" stroke="${ink}" stroke-width="7"><path d="M145 135H250V235H145Z"/><path d="M328 95H420V205H328Z"/><path d="M505 145H600V240H505Z"/></g><g stroke="${ink}" stroke-width="7"><path d="M197 90V135M374 50V95M552 100V145"/></g><g fill="${paper}" opacity=".95"><circle cx="90" cy="280" r="45"/><circle cx="132" cy="250" r="38"/><circle cx="174" cy="282" r="42"/><circle cx="610" cy="310" r="42"/><circle cx="570" cy="280" r="32"/></g>`,
      flower: `<g stroke="${ink}" stroke-width="9" stroke-linecap="round"><path d="M200 430Q205 325 210 240M340 435Q345 315 340 200M500 430Q495 335 510 250"/></g><g fill="${paper}" stroke="${accent}" stroke-width="5">${[[210,230],[340,190],[510,240],[160,340],[565,355]].map(([x,y],i)=>Array.from({length:5},(_,n)=>{const a=n*Math.PI*2/5;return `<ellipse cx="${x+Math.cos(a)*22}" cy="${y+Math.sin(a)*22}" rx="17" ry="27" transform="rotate(${n*72} ${x+Math.cos(a)*22} ${y+Math.sin(a)*22})"/>`;}).join('')+`<circle cx="${x}" cy="${y}" r="13" fill="${accent}"/>`).join('')}</g><path d="M105 450Q360 410 615 450" stroke="${mid}" stroke-width="18" fill="none"/>`,
      river: `<path d="M0 310Q130 270 255 320T500 315T720 300V500H0Z" fill="${far}"/><path d="M0 360Q140 320 270 370T520 365T720 350" fill="none" stroke="${paper}" stroke-width="13" opacity=".8"/><path d="M0 420Q160 380 300 430T720 410" fill="none" stroke="${mid}" stroke-width="15"/><g fill="${accent}"><path d="M270 300Q305 270 340 300Q305 330 270 300Z"/><path d="M440 360Q470 330 505 360Q470 390 440 360Z"/><circle cx="328" cy="298" r="4" fill="${ink}"/><circle cx="493" cy="358" r="4" fill="${ink}"/></g>`,
      mountain: `<path d="M0 370L150 130 270 310 430 105 720 385V500H0Z" fill="${far}"/><path d="M430 105L375 190 438 172 490 210Z" fill="${paper}"/><path d="M0 405L170 280 320 410 505 260 720 425V500H0Z" fill="${mid}"/><path d="M270 500Q300 420 365 370T460 280Q435 405 520 500Z" fill="${paper}" opacity=".9"/>`,
      shop: `<g transform="translate(365 250)"><path d="M-190 145V-50H190V145Z" fill="${paper}"/><path d="M-215-50L-175-145H175L215-50Z" fill="${accent}" stroke="${ink}" stroke-width="9"/><path d="M-215-50H215V-5H-215Z" fill="${ink}"/><rect x="-130" y="15" width="95" height="130" fill="${far}"/><rect x="25" y="10" width="128" height="76" fill="${mid}"/><rect x="35" y="100" width="108" height="45" fill="${accent}"/><path d="M-130 160H160" stroke="${ink}" stroke-width="10"/></g>`,
      workplace: `<g transform="translate(365 260)"><path d="M-220 130V-20L-100-90V-20L25-90V-20L150-90V130Z" fill="${paper}" stroke="${ink}" stroke-width="9"/><path d="M-220-20H150" stroke="${ink}" stroke-width="10"/><g fill="${far}"><rect x="-175" y="5" width="43" height="45"/><rect x="-85" y="5" width="43" height="45"/><rect x="5" y="5" width="43" height="45"/></g><path d="M185 130V-140H210V130Z" fill="${accent}"/><path d="M198-140L185-195H210Z" fill="${mid}"/></g>`,
      cafe: `<g transform="translate(365 300)"><path d="M-210 65H210" stroke="${ink}" stroke-width="18" stroke-linecap="round"/><path d="M-165 65V180M165 65V180" stroke="${ink}" stroke-width="12"/><path d="M-105-5H75V62H-105Z" fill="${paper}" stroke="${ink}" stroke-width="8"/><path d="M75 8Q145 5 132 40Q120 65 75 55" fill="none" stroke="${ink}" stroke-width="9"/><path d="M-60-5Q-48-45-35-5M-10-5Q2-48 15-5" fill="none" stroke="${accent}" stroke-width="8"/><path d="M-160-105H160" stroke="${accent}" stroke-width="12"/><path d="M-120-105V-45M0-105V-45M120-105V-45" stroke="${ink}" stroke-width="7"/></g>`,
      urban: `<g fill="${ink}"><path d="M65 340V170H205V340Z"/><path d="M230 340V110H385V340Z"/><path d="M410 340V190H575V340Z"/></g><g fill="${paper}" opacity=".85"><path d="M95 205H125V242H95ZM150 205H180V242H150ZM260 150H295V190H260ZM320 150H355V190H320ZM450 230H490V268H450ZM515 230H550V268H515Z"/></g><path d="M0 380H720" stroke="${accent}" stroke-width="12"/>`,
      village: `<path d="M0 340Q145 245 285 335T720 295V500H0Z" fill="${mid}"/><g transform="translate(385 270)"><path d="M-145 110V-12L0-125 145-12V110Z" fill="${paper}" stroke="${ink}" stroke-width="8"/><path d="M-165-10L0-145 165-10" fill="none" stroke="${accent}" stroke-width="18" stroke-linecap="round"/><rect x="-38" y="28" width="76" height="82" fill="${far}"/><rect x="-108" y="8" width="42" height="45" fill="${mid}"/><rect x="66" y="8" width="42" height="45" fill="${mid}"/></g><path d="M0 430Q170 398 330 430T720 420" fill="none" stroke="${paper}" stroke-width="12" opacity=".7"/>`,
      mystery: `<g transform="translate(365 245)"><path d="M-205 150V-65L0-165 205-65V150Z" fill="${ink}"/><path d="M-140 150V-25H140V150Z" fill="${far}"/><path d="M-60 150V20Q0-35 60 20V150Z" fill="${paper}"/><circle cx="0" cy="-55" r="35" fill="${accent}"/><path d="M-245 160H245" stroke="${accent}" stroke-width="10"/></g>`
    };
    const extraScenes = {
      counting: `<g fill="${paper}" stroke="${ink}" stroke-width="7">${Array.from({length:9},(_,i)=>`<circle cx="${170+(i%3)*185}" cy="${150+Math.floor(i/3)*105}" r="${18+(i%2)*5}"/>`).join('')}</g><g fill="${accent}"><circle cx="170" cy="150" r="8"/><circle cx="355" cy="255" r="8"/><circle cx="540" cy="360" r="8"/></g><path d="M90 410Q360 360 630 410" stroke="${mid}" stroke-width="18" fill="none"/>`,
      errand: `<g transform="translate(365 280)"><path d="M-155-35H155L125 155H-125Z" fill="${paper}" stroke="${ink}" stroke-width="10"/><path d="M-68-35Q-65-125 0-125Q65-125 68-35" fill="none" stroke="${ink}" stroke-width="13"/><path d="M-45 25V105M45 25V105" stroke="${accent}" stroke-width="22" stroke-linecap="round"/><path d="M-95-85L-125-180M-45-100L-55-205" stroke="${mid}" stroke-width="25" stroke-linecap="round"/></g>`,
      directions: `<g transform="translate(360 260)" stroke="${ink}" stroke-width="14" stroke-linejoin="round"><path d="M0-165V170"/><path d="M0-115H190L145-165M190-115L145-65" fill="${paper}"/><path d="M0 10H-205L-160-40M-205 10L-160 60" fill="${mid}"/><path d="M0 95H130L92 55M130 95L92 135" fill="${accent}"/></g><path d="M90 430H630" stroke="${far}" stroke-width="20"/>`,
      map: `<g transform="translate(360 255)"><path d="M-210-130L-70-165L75-120L210-160V140L75 180L-70 135L-210 175Z" fill="${paper}" stroke="${ink}" stroke-width="10"/><path d="M-70-165V135M75-120V180" stroke="${mid}" stroke-width="8"/><path d="M-165 70L-35-55L45 25L165-70" fill="none" stroke="${accent}" stroke-width="17" stroke-dasharray="18 15"/><circle cx="165" cy="-70" r="20" fill="${far}"/></g>`,
      snowletter: `<g transform="translate(350 260) rotate(-7)"><rect x="-175" y="-125" width="350" height="250" rx="14" fill="${paper}" stroke="${ink}" stroke-width="9"/><path d="M-168-112L0 15 168-112" fill="none" stroke="${accent}" stroke-width="12"/><path d="M-150 105L-25-5M150 105L25-5" stroke="${mid}" stroke-width="9"/></g><g stroke="${paper}" stroke-width="8" stroke-linecap="round"><path d="M105 105V155M80 130H130M85 110L125 150M125 110L85 150"/><path d="M570 300V350M545 325H595M550 305L590 345M590 305L550 345"/></g>`,
      rainbow: `<g fill="none" stroke-linecap="round"><path d="M135 345A225 225 0 0 1 585 345" stroke="${accent}" stroke-width="28"/><path d="M175 345A185 185 0 0 1 545 345" stroke="${paper}" stroke-width="25"/><path d="M215 345A145 145 0 0 1 505 345" stroke="${mid}" stroke-width="24"/></g><g fill="${paper}"><circle cx="110" cy="355" r="45"/><circle cx="155" cy="330" r="50"/><circle cx="200" cy="360" r="38"/><circle cx="520" cy="355" r="42"/><circle cx="565" cy="330" r="48"/><circle cx="610" cy="360" r="36"/></g>`,
      presentation: `<g transform="translate(360 240)"><rect x="-220" y="-145" width="440" height="250" rx="14" fill="${paper}" stroke="${ink}" stroke-width="10"/><rect x="-175" y="-105" width="350" height="170" fill="${far}"/><path d="M-115 30L-35-45L35 10L110-70" fill="none" stroke="${accent}" stroke-width="14"/><path d="M0 105V190M-75 190H75" stroke="${ink}" stroke-width="14"/></g>`,
      backpack: `<g transform="translate(365 250)"><path d="M-125-95Q-125-160 0-160Q125-160 125-95V150Q125 185 85 185H-85Q-125 185-125 150Z" fill="${far}" stroke="${ink}" stroke-width="12"/><path d="M-65-120V-175Q-65-205 0-205Q65-205 65-175V-120" fill="none" stroke="${ink}" stroke-width="13"/><rect x="-90" y="-10" width="180" height="105" rx="20" fill="${paper}"/><path d="M-35 5V80M35 5V80" stroke="${accent}" stroke-width="14"/></g>`,
      booktown: `<g transform="translate(360 300)"><path d="M0-10Q-145-95-270-35V150Q-130 90 0 180Q130 90 270 150V-35Q145-95 0-10Z" fill="${paper}" stroke="${ink}" stroke-width="10"/><path d="M0-10V180" stroke="${ink}" stroke-width="9"/><g fill="${far}"><path d="M-190-35V-145H-95V-55ZM-75-50V-210H30V-45ZM55-45V-160H160V-20Z"/></g><g fill="${accent}"><rect x="-165" y="-110" width="20" height="45"/><rect x="-42" y="-170" width="18" height="60"/><rect x="95" y="-120" width="22" height="52"/></g></g>`,
      shopdialog: `<g transform="translate(350 285)"><path d="M-185 135V-55H185V135Z" fill="${paper}" stroke="${ink}" stroke-width="10"/><path d="M-210-55L-170-145H170L210-55Z" fill="${accent}" stroke="${ink}" stroke-width="10"/><path d="M-210-55H210V-10H-210Z" fill="${ink}"/><rect x="-120" y="10" width="95" height="125" fill="${mid}"/><rect x="25" y="10" width="125" height="75" fill="${far}"/></g><path d="M465 80H620Q650 80 650 110V165Q650 195 620 195H560L525 225V195H465Q435 195 435 165V110Q435 80 465 80Z" fill="${paper}" stroke="${ink}" stroke-width="8"/>`,
      stationmeeting: `<g transform="translate(365 260)"><circle cx="0" cy="-15" r="150" fill="${paper}" stroke="${ink}" stroke-width="12"/><circle cx="0" cy="-15" r="12" fill="${accent}"/><path d="M0-15V-115M0-15L80 35" stroke="${ink}" stroke-width="13" stroke-linecap="round"/><path d="M-195 165H195M-175 185H175" stroke="${far}" stroke-width="13"/></g>`,
      kitchen: `<g transform="translate(365 310)"><path d="M-175-15H175V115Q175 160 130 160H-130Q-175 160-175 115Z" fill="${paper}" stroke="${ink}" stroke-width="12"/><path d="M-210-15H210" stroke="${ink}" stroke-width="18" stroke-linecap="round"/><path d="M-110-60Q-150-115-110-155M0-60Q-40-115 0-155M110-60Q70-115 110-155" stroke="${mid}" stroke-width="13" fill="none" stroke-linecap="round"/><path d="M-85 15V105M0 15V105M85 15V105" stroke="${accent}" stroke-width="12"/></g>`,
      sunrise: `<g><rect x="155" y="110" width="410" height="315" rx="18" fill="${paper}" stroke="${ink}" stroke-width="12"/><path d="M360 115V425M160 275H560" stroke="${ink}" stroke-width="10"/><circle cx="360" cy="275" r="72" fill="${accent}"/><path d="M245 310Q360 180 475 310" fill="none" stroke="${mid}" stroke-width="18"/><path d="M210 405H510" stroke="${far}" stroke-width="16"/></g>`,
      hobby: `<g transform="translate(355 275) rotate(-8)"><rect x="-155" y="-180" width="310" height="360" rx="18" fill="${paper}" stroke="${ink}" stroke-width="10"/><path d="M-105-95H105M-105-20H65M-105 55H105" stroke="${mid}" stroke-width="14" stroke-linecap="round"/><circle cx="65" cy="110" r="38" fill="${accent}"/><path d="M-95 135L-45 95L-5 135" fill="none" stroke="${far}" stroke-width="12"/></g>`,
      nightwalk: `<g><path d="M0 390Q150 335 300 390T720 380V500H0Z" fill="${far}"/><path d="M360 390V95M290 95H430L400 130H320Z" fill="${ink}"/><path d="M315 130Q360 70 405 130L455 265H265Z" fill="${accent}" opacity=".5"/><path d="M330 395Q360 335 390 395" stroke="${paper}" stroke-width="14" fill="none"/></g>`,
      rest: `<g transform="translate(355 310)"><path d="M-180 15H180V95H-180Z" fill="${paper}" stroke="${ink}" stroke-width="10"/><path d="M-145 95V165M145 95V165" stroke="${ink}" stroke-width="14"/><path d="M-65 15V-70H65V15" fill="${mid}"/><path d="M0-70V-205M0-170Q-110-225-145-145Q-85-105 0-170Q75-240 145-145Q85-100 0-170Z" fill="${far}" stroke="${ink}" stroke-width="8"/></g>`,
      bus: `<g transform="translate(360 275)"><rect x="-250" y="-135" width="500" height="250" rx="65" fill="${paper}" stroke="${ink}" stroke-width="12"/><rect x="-205" y="-92" width="410" height="105" rx="18" fill="${far}"/><path d="M-105-92V13M0-92V13M105-92V13" stroke="${paper}" stroke-width="8"/><circle cx="-155" cy="125" r="42" fill="${ink}"/><circle cx="155" cy="125" r="42" fill="${ink}"/><path d="M-205 60H205" stroke="${accent}" stroke-width="18"/></g>`,
      wallet: `<g transform="translate(360 255) rotate(-5)"><rect x="-210" y="-110" width="420" height="245" rx="35" fill="${far}" stroke="${ink}" stroke-width="12"/><path d="M-210-25H210V95H-210Z" fill="${mid}"/><path d="M55-25H215V85H55Q5 85 5 30Q5-25 55-25Z" fill="${paper}" stroke="${ink}" stroke-width="9"/><circle cx="85" cy="30" r="13" fill="${accent}"/></g>`,
      strength: `<g transform="translate(360 250)" stroke="${ink}" stroke-width="18" stroke-linecap="round"><path d="M-175 0H175"/><path d="M-145-75V75M-105-95V95M105-95V95M145-75V75"/><path d="M-65 150Q0 190 65 150" fill="none" stroke="${accent}"/></g>`,
      meeting: `<g transform="translate(360 250)"><circle r="155" fill="${paper}" stroke="${ink}" stroke-width="12"/><circle r="12" fill="${accent}"/><path d="M0 0V-110M0 0L95 60" stroke="${ink}" stroke-width="15" stroke-linecap="round"/><g fill="${far}"><circle cx="-250" cy="150" r="30"/><circle cx="250" cy="150" r="30"/></g></g>`,
      speech: `<g><path d="M110 95H400Q445 95 445 140V250Q445 295 400 295H245L175 350V295H110Q65 295 65 250V140Q65 95 110 95Z" fill="${paper}" stroke="${ink}" stroke-width="10"/><path d="M365 270H575Q610 270 610 305V385Q610 420 575 420H500L455 455V420H365Q330 420 330 385V305Q330 270 365 270Z" fill="${mid}" stroke="${ink}" stroke-width="9"/><g fill="${accent}"><circle cx="160" cy="195" r="15"/><circle cx="235" cy="195" r="15"/><circle cx="310" cy="195" r="15"/></g></g>`,
      planner: `<g transform="translate(360 260) rotate(4)"><rect x="-175" y="-175" width="350" height="350" rx="18" fill="${paper}" stroke="${ink}" stroke-width="10"/><path d="M-175-80H175" stroke="${accent}" stroke-width="32"/><g stroke="${mid}" stroke-width="12" stroke-linecap="round"><path d="M-105-20H95M-105 45H95M-105 110H35"/></g><g fill="${far}"><rect x="-140" y="-135" width="22" height="55" rx="8"/><rect x="118" y="-135" width="22" height="55" rx="8"/></g></g>`,
      rainwindow: `<g transform="translate(360 255)"><rect x="-180" y="-180" width="360" height="360" rx="18" fill="${paper}" stroke="${ink}" stroke-width="12"/><path d="M0-180V180M-180 0H180" stroke="${ink}" stroke-width="10"/><path d="M-145 110L-95 35M-30 130L20 55M80 120L130 45" stroke="${mid}" stroke-width="12" stroke-linecap="round"/><circle cx="95" cy="-90" r="42" fill="${accent}" opacity=".8"/></g>`,
      siblings: `<g transform="translate(360 265)"><circle cx="-85" cy="-95" r="48" fill="${paper}" stroke="${ink}" stroke-width="9"/><circle cx="85" cy="-95" r="48" fill="${mid}" stroke="${ink}" stroke-width="9"/><path d="M-150 150V20Q-150-20-85-20Q-20-20-20 20V150ZM20 150V20Q20-20 85-20Q150-20 150 20V150Z" fill="${far}" stroke="${ink}" stroke-width="9"/><path d="M-22 25Q0-5 22 25Q44 55 0 85Q-44 55-22 25Z" fill="${accent}"/></g>`,
      bedroom: `<g transform="translate(360 300)"><rect x="-215" y="-15" width="430" height="150" rx="14" fill="${paper}" stroke="${ink}" stroke-width="10"/><rect x="-185" y="-65" width="140" height="85" rx="18" fill="${mid}"/><path d="M-215 135V180M215 135V180" stroke="${ink}" stroke-width="14"/><path d="M130-80V-180M80-180H180L155-135H105Z" fill="${accent}" stroke="${ink}" stroke-width="8"/></g>`,
      path: `<path d="M0 500V430Q80 400 120 350T210 270T300 215T390 180T500 100T720 50V500Z" fill="${paper}"/><path d="M0 500V430Q80 400 120 350T210 270T300 215T390 180T500 100T720 50" fill="none" stroke="${accent}" stroke-width="18"/><g fill="${far}"><circle cx="120" cy="340" r="30"/><circle cx="600" cy="120" r="42"/></g>`,
      oldhouse: `<g transform="translate(360 270)"><path d="M-190 120V-10L0-175 190-10V120Z" fill="${paper}" stroke="${ink}" stroke-width="12"/><path d="M-220-10L0-205 220-10" fill="none" stroke="${accent}" stroke-width="20"/><rect x="-45" y="30" width="90" height="90" fill="${far}"/><rect x="-145" y="15" width="55" height="55" fill="${mid}"/><rect x="90" y="15" width="55" height="55" fill="${mid}"/></g>`,
      music: `<g transform="translate(355 270)"><path d="M-220 105H220" stroke="${ink}" stroke-width="18" stroke-linecap="round"/><path d="M-135 105V-95M-135-95Q-135-160-75-160Q-15-160-15-95V105" fill="none" stroke="${paper}" stroke-width="22"/><path d="M70 40V-170L190-145V40" fill="none" stroke="${accent}" stroke-width="15"/><circle cx="45" cy="65" r="33" fill="${far}"/><circle cx="165" cy="65" r="33" fill="${far}"/></g>`,
      camera: `<g transform="translate(360 270)"><rect x="-220" y="-95" width="440" height="255" rx="28" fill="${paper}" stroke="${ink}" stroke-width="12"/><path d="M-125-95L-85-150H65L105-95" fill="${far}" stroke="${ink}" stroke-width="10"/><circle r="88" fill="${mid}" stroke="${ink}" stroke-width="14"/><circle r="48" fill="${ink}"/><circle cx="145" cy="-35" r="18" fill="${accent}"/></g>`,
      cinema: `<g transform="translate(360 255)"><rect x="-230" y="-155" width="460" height="285" rx="12" fill="${paper}" stroke="${ink}" stroke-width="12"/><rect x="-185" y="-115" width="370" height="205" fill="${far}"/><path d="M-60 90L80-12L-60-115Z" fill="${accent}"/><path d="M-175 165H175" stroke="${ink}" stroke-width="16"/></g>`,
      museum: `<g transform="translate(360 260)"><rect x="-205" y="-170" width="410" height="340" rx="12" fill="${accent}" stroke="${ink}" stroke-width="12"/><rect x="-165" y="-130" width="330" height="260" fill="${paper}"/><path d="M-145 70L-50-30L15 35L78-42L145 70Z" fill="${far}"/><circle cx="95" cy="-75" r="26" fill="${mid}"/></g>`,
      vegetable: `<g transform="translate(360 280)"><path d="M-190-15H190L145 150H-145Z" fill="${paper}" stroke="${ink}" stroke-width="11"/><path d="M-130-15Q-115-120-50-70Q-10-160 45-75Q125-125 135-15" fill="${mid}" stroke="${ink}" stroke-width="10"/><g fill="${accent}"><circle cx="-70" cy="25" r="42"/><circle cx="35" cy="30" r="48"/><circle cx="110" cy="45" r="34"/></g></g>`,
      farm: `<g transform="translate(360 270)"><path d="M-205 135V-35L0-170 205-35V135Z" fill="${paper}" stroke="${ink}" stroke-width="11"/><path d="M-235-30L0-190 235-30" fill="none" stroke="${accent}" stroke-width="20"/><rect x="-55" y="25" width="110" height="110" fill="${far}"/><path d="M-190 150H190" stroke="${ink}" stroke-width="12"/><circle cx="-140" cy="100" r="23" fill="${mid}"/><circle cx="140" cy="100" r="23" fill="${mid}"/></g>`,
      weather: `<g><circle cx="510" cy="145" r="82" fill="${accent}"/><path d="M160 320Q95 320 95 255Q95 195 165 185Q190 90 285 105Q365 105 390 185Q470 185 470 255Q470 320 410 320Z" fill="${paper}" stroke="${ink}" stroke-width="10"/><path d="M250 350L220 410M335 350L305 410" stroke="${mid}" stroke-width="14" stroke-linecap="round"/></g>`,
      lunch: `<g transform="translate(360 270)"><rect x="-210" y="-125" width="420" height="250" rx="24" fill="${paper}" stroke="${ink}" stroke-width="12"/><path d="M-80-125V125M65-125V125" stroke="${ink}" stroke-width="9"/><circle cx="-145" cy="-20" r="52" fill="${mid}"/><rect x="-45" y="-72" width="85" height="100" rx="10" fill="${accent}"/><path d="M100-65V90M130-65V90" stroke="${far}" stroke-width="12" stroke-linecap="round"/></g>`,
      snowhome: `<g transform="translate(360 275)"><path d="M-175 130V-5L0-155 175-5V130Z" fill="${paper}" stroke="${ink}" stroke-width="11"/><path d="M-210-5L0-180 210-5" fill="none" stroke="${mid}" stroke-width="25"/><rect x="-42" y="30" width="84" height="100" fill="${far}"/><g stroke="${paper}" stroke-width="8" stroke-linecap="round"><path d="M-255 60V110M-280 85H-230M-274 67L-236 103M-236 67L-274 103"/><path d="M240 170V220M215 195H265M221 177L259 213M259 177L221 213"/></g></g>`,
      notebook: `<g transform="translate(360 260) rotate(-4)"><rect x="-165" y="-180" width="330" height="360" rx="16" fill="${paper}" stroke="${ink}" stroke-width="11"/><path d="M-115-115H115M-115-25H115M-115 65H75" stroke="${mid}" stroke-width="11" stroke-linecap="round"/><path d="M-205-125V125" stroke="${accent}" stroke-width="14" stroke-dasharray="12 15"/><circle cx="80" cy="115" r="24" fill="${far}"/></g>`,
      tutor: `<g transform="translate(360 275)"><path d="M0-10Q-135-90-245-35V140Q-120 95 0 160Q120 95 245 140V-35Q135-90 0-10Z" fill="${paper}" stroke="${ink}" stroke-width="10"/><path d="M0-10V160" stroke="${ink}" stroke-width="8"/><circle cx="-115" cy="-145" r="37" fill="${mid}"/><circle cx="115" cy="-145" r="37" fill="${accent}"/><path d="M-170-35Q-115-115-60-35M60-35Q115-115 170-35" fill="none" stroke="${far}" stroke-width="13"/></g>`,
      exam: `<g transform="translate(360 260) rotate(3)"><rect x="-170" y="-185" width="340" height="370" rx="18" fill="${paper}" stroke="${ink}" stroke-width="11"/><rect x="-75" y="-220" width="150" height="65" rx="15" fill="${accent}" stroke="${ink}" stroke-width="8"/><g stroke="${mid}" stroke-width="12" stroke-linecap="round"><path d="M-95-70H105M-95 15H105M-95 100H50"/></g><g fill="${far}"><path d="M-130-85L-110-60L-75-105" fill="none" stroke="${far}" stroke-width="12"/><path d="M-130 0L-110 25L-75-20" fill="none" stroke="${far}" stroke-width="12"/></g></g>`,
      laboratory: `<g transform="translate(360 265)"><path d="M-45-175H45M-25-175V-50L-140 145Q-155 175-115 175H115Q155 175 140 145L25-50V-175" fill="${paper}" stroke="${ink}" stroke-width="12"/><path d="M-95 80Q0 35 95 80L130 145H-130Z" fill="${mid}"/><circle cx="-45" cy="95" r="12" fill="${accent}"/><circle cx="55" cy="120" r="15" fill="${accent}"/></g>`,
      graduation: `<g transform="translate(360 255)"><path d="M-225-55L0-165L225-55L0 55Z" fill="${ink}"/><path d="M-145-15V80Q0 165 145 80V-15" fill="${paper}" stroke="${ink}" stroke-width="10"/><path d="M220-55V75" stroke="${accent}" stroke-width="12"/><circle cx="220" cy="95" r="18" fill="${accent}"/></g>`,
      medicine: `<g transform="translate(360 260)"><rect x="-110" y="-115" width="220" height="290" rx="28" fill="${paper}" stroke="${ink}" stroke-width="12"/><rect x="-65" y="-175" width="130" height="65" rx="12" fill="${accent}" stroke="${ink}" stroke-width="9"/><rect x="-75" y="-25" width="150" height="115" rx="12" fill="${mid}"/><path d="M0-5V70M-38 32H38" stroke="${paper}" stroke-width="20" stroke-linecap="round"/></g>`,
      factory: `<g transform="translate(360 285)"><path d="M-235 125V-15L-100 60V-20L35 55V-40L225 60V125Z" fill="${paper}" stroke="${ink}" stroke-width="11"/><path d="M-150-15V-190H-95V20M80-40V-220H140V-10" fill="${far}" stroke="${ink}" stroke-width="9"/><g fill="${mid}"><rect x="-175" y="75" width="48" height="50"/><rect x="-70" y="75" width="48" height="50"/><rect x="35" y="75" width="48" height="50"/></g></g>`,
      microscope: `<g transform="translate(360 270)" stroke="${ink}" stroke-width="18" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="M-70-155L35-50L-10-5L-115-110Z" fill="${paper}"/><path d="M35-50Q155 25 70 120H-70Q-145 120-145 55"/><path d="M-140 150H160"/><path d="M-15 115V150"/><path d="M-110-110L-155-155" stroke="${accent}"/></g>`,
      recovery: `<g transform="translate(360 255)"><path d="M0 145Q-205 0-190-95Q-180-180-85-165Q-25-155 0-80Q25-155 85-165Q180-180 190-95Q205 0 0 145Z" fill="${accent}" stroke="${ink}" stroke-width="11"/><path d="M-85-5L-25 55L95-65" fill="none" stroke="${paper}" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/></g>`,
      walking: `<g stroke="${ink}" stroke-width="9" fill="${paper}"><ellipse cx="270" cy="175" rx="42" ry="68" transform="rotate(-20 270 175)"/><ellipse cx="430" cy="325" rx="42" ry="68" transform="rotate(20 430 325)"/><g fill="${mid}" stroke="none"><circle cx="250" cy="100" r="12"/><circle cx="275" cy="88" r="12"/><circle cx="300" cy="95" r="12"/><circle cx="410" cy="250" r="12"/><circle cx="435" cy="238" r="12"/><circle cx="460" cy="247" r="12"/></g></g>`,
      crossroad: `<g><path d="M0 355H720M360 0V500" stroke="${paper}" stroke-width="46"/><path d="M0 355H720M360 0V500" stroke="${ink}" stroke-width="5" stroke-dasharray="22 18"/><rect x="500" y="70" width="65" height="210" rx="22" fill="${ink}"/><circle cx="532" cy="115" r="19" fill="${accent}"/><circle cx="532" cy="175" r="19" fill="${mid}"/><circle cx="532" cy="235" r="19" fill="${paper}"/></g>`,
      parcel: `<g transform="translate(360 260)"><path d="M-180-105L0-190L180-105V115L0 200L-180 115Z" fill="${paper}" stroke="${ink}" stroke-width="12"/><path d="M-180-105L0-20L180-105M0-20V200" fill="none" stroke="${accent}" stroke-width="16"/><path d="M-60-160L120-75" stroke="${mid}" stroke-width="20"/></g>`,
      laundry: `<g><path d="M100 110H620" stroke="${ink}" stroke-width="13"/><g fill="${paper}" stroke="${ink}" stroke-width="8"><path d="M155 115L125 340H250L220 115Z"/><path d="M325 115L295 340H420L390 115Z"/><path d="M495 115L465 340H590L560 115Z"/></g><g stroke="${accent}" stroke-width="12"><path d="M185 95V115M355 95V115M525 95V115"/></g></g>`,
      market: `<g transform="translate(360 285)"><path d="M-215 130V-35H215V130Z" fill="${paper}" stroke="${ink}" stroke-width="10"/><path d="M-240-35L-200-155H200L240-35Z" fill="${accent}" stroke="${ink}" stroke-width="10"/><path d="M-240-35H240V15H-240Z" fill="${ink}"/><g fill="${mid}"><circle cx="-115" cy="40" r="40"/><circle cx="0" cy="55" r="48"/><circle cx="120" cy="40" r="38"/></g></g>`,
      building: `<g transform="translate(360 270)"><path d="M-210 150V-100L0-190 210-100V150Z" fill="${paper}" stroke="${ink}" stroke-width="12"/><path d="M-245-100L0-220 245-100" fill="none" stroke="${accent}" stroke-width="17"/><g fill="${mid}"><rect x="-150" y="-60" width="50" height="90" rx="20"/><rect x="-25" y="-60" width="50" height="90" rx="20"/><rect x="100" y="-60" width="50" height="90" rx="20"/></g><rect x="-45" y="45" width="90" height="105" fill="${far}"/></g>`,
      festivalwork: `<g><path d="M105 125H615M145 125V355M575 125V355" stroke="${ink}" stroke-width="13"/><path d="M145 155Q360 290 575 155" fill="none" stroke="${accent}" stroke-width="10"/><g fill="${paper}" stroke="${ink}" stroke-width="7"><path d="M210 190H270V280H210Z"/><path d="M330 225H390V315H330Z"/><path d="M450 190H510V280H450Z"/></g><g stroke="${mid}" stroke-width="10"><path d="M240 170V190M360 205V225M480 170V190"/></g></g>`,
      room: `<g transform="translate(360 270)"><rect x="-225" y="-165" width="450" height="315" rx="8" fill="${paper}" stroke="${ink}" stroke-width="10"/><rect x="-170" y="-100" width="130" height="95" fill="${mid}"/><path d="M-195 85H5V150H-195Z" fill="${far}" stroke="${ink}" stroke-width="9"/><path d="M-170 85V30H-30V85" fill="none" stroke="${ink}" stroke-width="10"/><circle cx="140" cy="-75" r="38" fill="${accent}"/><path d="M100-25H180V95H100Z" fill="${mid}"/></g>`,
      destination: `<g transform="translate(360 255)"><path d="M0-170V180" stroke="${ink}" stroke-width="18"/><path d="M0-135H205L160-185M205-135L160-85" fill="${paper}" stroke="${ink}" stroke-width="10"/><path d="M0-20H-205L-160-70M-205-20L-160 30" fill="${mid}" stroke="${ink}" stroke-width="10"/><path d="M0 85H145L105 45M145 85L105 125" fill="${accent}" stroke="${ink}" stroke-width="10"/></g>`
    };
    return extraScenes[key] || scenes[key] || scenes.village;
  }

  function drawEnvironment(key, p, variant, seed) {
    const indoor = new Set(['school','classroom','bookshop','notebook','tutor','exam','laboratory','hospital','medicine','factory','microscope','recovery','workplace','cafe','kitchen','lunch','camera','cinema','museum','bedroom','oldhouse','room','siblings','speech','planner','memory','letter','calendar','counting','presentation','booktown','shopdialog','vegetable','graduation']);
    const urban = new Set(['station','stationmeeting','shop','market','bus','urban','building','crossroad','directions','map','meeting','destination','errand','parcel','laundry','festivalwork']);
    const waterside = new Set(['river','rain','rainwindow','weather','snow','snowhome','walking','nightwalk']);
    const community = new Set(['festival','flower','gift','family','strength','rest','sunrise','hobby','mountain','farm']);
    if (indoor.has(key)) {
      const windowX = 105 + (seed % 3) * 34;
      const shelf = variant % 2 === 0
        ? `<path d="M70 320H650M95 320V185H270V320M110 205H255M110 250H255" fill="none" stroke="${p.paper}" stroke-width="10" opacity=".28"/>`
        : `<path d="M80 335H640M100 335V290H620V335" fill="none" stroke="${p.ink}" stroke-width="12" opacity=".2"/>`;
      return `<g opacity=".72"><path d="M45 55H675V435H45Z" fill="${p.paper}" opacity=".07"/><path d="M${windowX} 85H${windowX+160}V225H${windowX}Z" fill="${p.mid}" opacity=".42" stroke="${p.paper}" stroke-width="8"/><path d="M${windowX+80} 85V225M${windowX} 155H${windowX+160}" stroke="${p.paper}" stroke-width="7" opacity=".45"/><path d="M45 385H675" stroke="${p.paper}" stroke-width="12" opacity=".35"/>${shelf}<circle cx="590" cy="105" r="28" fill="${p.accent}" opacity=".5"/></g>`;
    }
    if (urban.has(key)) {
      return `<g opacity=".72"><path d="M0 315L0 185L115 130L220 185V315M220 315V115H355V315M355 315V170L475 120L600 170V315M600 315V205H720V315" fill="${p.far}" stroke="${p.paper}" stroke-width="5" opacity=".55"/><g fill="${p.paper}" opacity=".28"><path d="M35 205H75V245H35ZM130 205H170V245H130ZM250 155H285V200H250ZM310 155H345V200H310ZM400 205H440V245H400ZM510 205H550V245H510ZM635 230H675V270H635Z"/></g><path d="M0 382Q180 345 360 382T720 370V500H0Z" fill="${p.ink}" opacity=".4"/><path d="M0 420H720" stroke="${p.paper}" stroke-width="6" stroke-dasharray="28 22" opacity=".3"/></g>`;
    }
    if (waterside.has(key)) {
      return `<g opacity=".78"><path d="M0 230Q120 190 240 232T480 230T720 220V500H0Z" fill="${p.mid}" opacity=".45"/><path d="M0 300Q135 265 270 300T540 300T720 285M0 365Q135 330 270 365T540 365T720 350M0 430Q135 395 270 430T540 430T720 415" fill="none" stroke="${p.paper}" stroke-width="7" opacity=".33"/><path d="M0 205Q115 150 230 205T460 200T720 185" fill="none" stroke="${p.far}" stroke-width="25"/></g>`;
    }
    if (community.has(key)) {
      return `<g opacity=".75"><path d="M0 330Q140 255 260 325T500 300T720 305V500H0Z" fill="${p.far}"/><path d="M80 330V235L160 175L240 235V330M500 330V235L575 180L650 235V330" fill="${p.paper}" opacity=".7" stroke="${p.ink}" stroke-width="7"/><path d="M300 340Q320 240 340 200Q365 240 385 340" fill="${p.mid}" stroke="${p.ink}" stroke-width="7"/><circle cx="350" cy="180" r="42" fill="${p.mid}"/></g>`;
    }
    // Travel/nature is the deliberate fallback, not a generic village illustration.
    return `<g opacity=".78"><path d="M0 325L145 165L260 295L390 120L565 315L650 190L720 285V500H0Z" fill="${p.far}"/><path d="M0 390Q170 345 340 395T720 370V500H0Z" fill="${p.ground}"/><path d="M300 500Q350 420 410 390Q465 360 510 330" fill="none" stroke="${p.paper}" stroke-width="16" opacity=".38"/></g>`;
  }

  function render(item) {
    const key = classify(item);
    const identity = `${item?.id || ''}|${item?.title || ''}|${item?.baseTitle || ''}|${item?.level || ''}`;
    const seed = hash(identity);
    const seedB = secondaryHash(`${identity}|${item?.genre || ''}|${item?.topic || ''}`);
    const p = PALETTES[seed % PALETTES.length];
    const variant = seedB % 11;
    const stars = Array.from({ length: 14 }, (_, index) => {
      const x = (seedB + index * 97) % 690 + 15;
      const y = (seedB * (index + 3) + index * 31) % 165 + 18;
      const radius = 2 + ((seedB + index) % 4);
      return `<circle cx="${x}" cy="${y}" r="${radius}" fill="${p.paper}" opacity=".${5 + (index % 4)}"/>`;
    }).join('');
    const environment = drawEnvironment(key, p, variant, seed);
    const subject = drawSubject(key, p, variant);
    const variantMark = variant % 3 === 0
      ? `<g fill="${p.accent}" opacity=".82"><circle cx="${105 + (seed % 70)}" cy="${110 + (seedB % 35)}" r="13"/><circle cx="${600 - (seedB % 55)}" cy="${365 + (seed % 25)}" r="9"/></g>`
      : variant % 3 === 1
        ? `<path d="M75 410Q185 ${370 + seed % 22} 290 410T650 410" fill="none" stroke="${p.paper}" stroke-width="6" opacity=".34"/>`
        : `<g fill="${p.paper}" opacity=".28"><circle cx="${100 + seed % 60}" cy="390" r="18"/><circle cx="${615 - seedB % 60}" cy="90" r="11"/></g>`;
    const frame = `<path d="M24 24H696V476H24Z" fill="none" stroke="${p.paper}" stroke-width="7" opacity=".52"/><path d="M42 42H678V458H42Z" fill="none" stroke="${p.ink}" stroke-width="2" opacity=".24"/>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 500" role="img" aria-label="Ilustrasi: ${SUBJECT_LABELS[key] || 'cerita'}"><rect width="720" height="500" fill="${p.sky}"/>${environment}${stars}${subject}${variantMark}<path d="M0 468Q175 440 360 468T720 450V500H0Z" fill="${p.ink}" opacity=".9"/>${frame}</svg>`;
  }

  function audit(readings) {
    const items = Array.isArray(readings) ? readings : [];
    const rows = items.map(item => ({ id: item.id, subject: classify(item), title: item.titleId || item.baseTitle || item.title || '', level: item.level || '' }));
    const counts = Object.create(null);
    rows.forEach(row => { counts[row.subject] = (counts[row.subject] || 0) + 1; });
    const artwork = items.map(item => render(item));
    const uniqueArtworkCount = new Set(artwork).size;
    const uniqueSceneCount = new Set(rows.map(row => row.subject)).size;
    const genericFallbackCount = rows.filter(row => row.subject === 'village').length;
    return { total: rows.length, distinctSubjects: uniqueSceneCount, uniqueArtworkCount, genericFallbackCount, counts, rows };
  }

  root.MofiraCoverRenderer = Object.freeze({ classify, render, audit, subjects: [...new Set([...RULES.map(([key]) => key), ...TITLE_RULES.map(([key]) => key)])] });
})(globalThis);
