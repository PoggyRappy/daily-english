// 讓每一套題目的片語種類和找錯誤題型輪流變化，不會一直出同一種。
import { ERROR_FORMATS, type ErrorFormat } from './schema';

export interface IdiomKind {
  id: string;
  zh: string;
  en: string; // 給 AI 看的說明和例子
}

/** 片語題輪流出的種類。 */
export const IDIOM_KINDS: IdiomKind[] = [
  { id: 'idiom', zh: '慣用語', en: 'everyday idiom whose meaning is not literal (e.g. cut corners, on the fence, hit the sack)' },
  { id: 'phrasal', zh: '片語動詞', en: 'phrasal verb (e.g. put off, come up with, fall through, look into)' },
  { id: 'collocation', zh: '搭配詞', en: 'fixed collocation useful for IELTS (e.g. pose a threat, bear in mind, a vicious circle)' },
  { id: 'preposition', zh: '介系詞片語', en: 'prepositional phrase (e.g. in the long run, on behalf of, at stake, by and large)' },
  { id: 'proverb', zh: '諺語', en: 'proverb or saying (e.g. every cloud has a silver lining, actions speak louder than words)' },
  { id: 'business', zh: '職場用語', en: 'workplace or business expression (e.g. touch base, get the ball rolling, a ballpark figure)' },
  { id: 'feeling', zh: '情緒與個性', en: 'idiom about feelings or personality (e.g. over the moon, down in the dumps, a cold fish)' },
  { id: 'discourse', zh: '寫作口說連接語', en: 'linking or discourse phrase for IELTS writing/speaking (e.g. by the same token, all things considered, to put it another way)' },
];

/** 第 n 套題目（從 1 開始）要出的片語種類與找錯誤題型。 */
export function pickVariety(n: number): { idiomKind: IdiomKind; errorFormat: ErrorFormat } {
  const i = Math.max(0, n - 1);
  return { idiomKind: IDIOM_KINDS[i % IDIOM_KINDS.length], errorFormat: ERROR_FORMATS[i % ERROR_FORMATS.length] };
}
