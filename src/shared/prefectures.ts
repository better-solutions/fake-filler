/**
 * The 47 prefectures in JIS X 0401 order (code 1–47), with the readings
 * Japan Post uses and the landline area code of each prefectural capital
 * (MIC numbering plan). `generate` draws phones from it; it sits in shared
 * because the format step will match prefecture selects against it by code
 * and romaji (ticket 05).
 */

export interface Prefecture {
  /** JIS X 0401 code, 1–47. */
  code: number;
  kanji: string;
  /** Full-width katakana, as in Japan Post's `utf_ken_all.csv`. */
  kana: string;
  romaji: string;
  /** Landline area code with its trunk `0` (`03`, `011`, `0776`): area code + local exchange is 6 digits. */
  areaCode: string;
}

type NonEmptyList<T> = readonly [T, ...T[]];

// prettier-ignore
export const PREFECTURES: NonEmptyList<Prefecture> = [
  { code: 1, kanji: '北海道', kana: 'ホッカイドウ', romaji: 'Hokkaido', areaCode: '011' },
  { code: 2, kanji: '青森県', kana: 'アオモリケン', romaji: 'Aomori', areaCode: '017' },
  { code: 3, kanji: '岩手県', kana: 'イワテケン', romaji: 'Iwate', areaCode: '019' },
  { code: 4, kanji: '宮城県', kana: 'ミヤギケン', romaji: 'Miyagi', areaCode: '022' },
  { code: 5, kanji: '秋田県', kana: 'アキタケン', romaji: 'Akita', areaCode: '018' },
  { code: 6, kanji: '山形県', kana: 'ヤマガタケン', romaji: 'Yamagata', areaCode: '023' },
  { code: 7, kanji: '福島県', kana: 'フクシマケン', romaji: 'Fukushima', areaCode: '024' },
  { code: 8, kanji: '茨城県', kana: 'イバラキケン', romaji: 'Ibaraki', areaCode: '029' },
  { code: 9, kanji: '栃木県', kana: 'トチギケン', romaji: 'Tochigi', areaCode: '028' },
  { code: 10, kanji: '群馬県', kana: 'グンマケン', romaji: 'Gunma', areaCode: '027' },
  { code: 11, kanji: '埼玉県', kana: 'サイタマケン', romaji: 'Saitama', areaCode: '048' },
  { code: 12, kanji: '千葉県', kana: 'チバケン', romaji: 'Chiba', areaCode: '043' },
  { code: 13, kanji: '東京都', kana: 'トウキョウト', romaji: 'Tokyo', areaCode: '03' },
  { code: 14, kanji: '神奈川県', kana: 'カナガワケン', romaji: 'Kanagawa', areaCode: '045' },
  { code: 15, kanji: '新潟県', kana: 'ニイガタケン', romaji: 'Niigata', areaCode: '025' },
  { code: 16, kanji: '富山県', kana: 'トヤマケン', romaji: 'Toyama', areaCode: '076' },
  { code: 17, kanji: '石川県', kana: 'イシカワケン', romaji: 'Ishikawa', areaCode: '076' },
  { code: 18, kanji: '福井県', kana: 'フクイケン', romaji: 'Fukui', areaCode: '0776' },
  { code: 19, kanji: '山梨県', kana: 'ヤマナシケン', romaji: 'Yamanashi', areaCode: '055' },
  { code: 20, kanji: '長野県', kana: 'ナガノケン', romaji: 'Nagano', areaCode: '026' },
  { code: 21, kanji: '岐阜県', kana: 'ギフケン', romaji: 'Gifu', areaCode: '058' },
  { code: 22, kanji: '静岡県', kana: 'シズオカケン', romaji: 'Shizuoka', areaCode: '054' },
  { code: 23, kanji: '愛知県', kana: 'アイチケン', romaji: 'Aichi', areaCode: '052' },
  { code: 24, kanji: '三重県', kana: 'ミエケン', romaji: 'Mie', areaCode: '059' },
  { code: 25, kanji: '滋賀県', kana: 'シガケン', romaji: 'Shiga', areaCode: '077' },
  { code: 26, kanji: '京都府', kana: 'キョウトフ', romaji: 'Kyoto', areaCode: '075' },
  { code: 27, kanji: '大阪府', kana: 'オオサカフ', romaji: 'Osaka', areaCode: '06' },
  { code: 28, kanji: '兵庫県', kana: 'ヒョウゴケン', romaji: 'Hyogo', areaCode: '078' },
  { code: 29, kanji: '奈良県', kana: 'ナラケン', romaji: 'Nara', areaCode: '0742' },
  { code: 30, kanji: '和歌山県', kana: 'ワカヤマケン', romaji: 'Wakayama', areaCode: '073' },
  { code: 31, kanji: '鳥取県', kana: 'トットリケン', romaji: 'Tottori', areaCode: '0857' },
  { code: 32, kanji: '島根県', kana: 'シマネケン', romaji: 'Shimane', areaCode: '0852' },
  { code: 33, kanji: '岡山県', kana: 'オカヤマケン', romaji: 'Okayama', areaCode: '086' },
  { code: 34, kanji: '広島県', kana: 'ヒロシマケン', romaji: 'Hiroshima', areaCode: '082' },
  { code: 35, kanji: '山口県', kana: 'ヤマグチケン', romaji: 'Yamaguchi', areaCode: '083' },
  { code: 36, kanji: '徳島県', kana: 'トクシマケン', romaji: 'Tokushima', areaCode: '088' },
  { code: 37, kanji: '香川県', kana: 'カガワケン', romaji: 'Kagawa', areaCode: '087' },
  { code: 38, kanji: '愛媛県', kana: 'エヒメケン', romaji: 'Ehime', areaCode: '089' },
  { code: 39, kanji: '高知県', kana: 'コウチケン', romaji: 'Kochi', areaCode: '088' },
  { code: 40, kanji: '福岡県', kana: 'フクオカケン', romaji: 'Fukuoka', areaCode: '092' },
  { code: 41, kanji: '佐賀県', kana: 'サガケン', romaji: 'Saga', areaCode: '0952' },
  { code: 42, kanji: '長崎県', kana: 'ナガサキケン', romaji: 'Nagasaki', areaCode: '095' },
  { code: 43, kanji: '熊本県', kana: 'クマモトケン', romaji: 'Kumamoto', areaCode: '096' },
  { code: 44, kanji: '大分県', kana: 'オオイタケン', romaji: 'Oita', areaCode: '097' },
  { code: 45, kanji: '宮崎県', kana: 'ミヤザキケン', romaji: 'Miyazaki', areaCode: '0985' },
  { code: 46, kanji: '鹿児島県', kana: 'カゴシマケン', romaji: 'Kagoshima', areaCode: '099' },
  { code: 47, kanji: '沖縄県', kana: 'オキナワケン', romaji: 'Okinawa', areaCode: '098' },
];

export function prefectureByCode(code: number): Prefecture | undefined {
  return PREFECTURES.find((p) => p.code === code);
}
