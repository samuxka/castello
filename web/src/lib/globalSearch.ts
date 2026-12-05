export interface SearchResult {
  key: string;
  title: string;
  category: string;
  detail?: string;
  keywords?: (string | null | undefined)[];
  open: () => void;
}

export function normalizeSearch(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function oneEditAway(left: string, right: string) {
  if (Math.abs(left.length - right.length) > 1) return false;
  const [shorter, longer] = left.length > right.length ? [right, left] : [left, right];
  let at = 0;
  while (at < shorter.length && shorter[at] === longer[at]) at++;
  if (shorter.length !== longer.length) return shorter.slice(at) === longer.slice(at + 1);
  return shorter.slice(at + 1) === longer.slice(at + 1)
    || (shorter[at] === longer[at + 1] && shorter[at + 1] === longer[at]
      && shorter.slice(at + 2) === longer.slice(at + 2));
}

export function indexSearch(results: SearchResult[]) {
  return results.map(result => {
    const title = normalizeSearch(result.title);
    const text = normalizeSearch([result.title, result.category, result.detail, ...(result.keywords ?? [])].join(' '));
    return { result, title, titleWords: title.split(' '), words: text.split(' '), compact: text.replace(/ /g, '') };
  });
}

export function searchCompany(index: ReturnType<typeof indexSearch>, query: string, limit = 10) {
  const pattern = normalizeSearch(query);
  if (!pattern) return [];
  const terms = pattern.split(' ');
  return index.flatMap(item => {
    let score = item.title === pattern ? 100 : item.title.startsWith(pattern) ? 55 : 0;
    for (const term of terms) {
      if (item.titleWords.includes(term)) score += 12;
      else if (item.words.includes(term)) score += 8;
      else if (term.length > 1 && item.words.some(word => word.startsWith(term))) score += 6;
      else if (term.length > 1 && item.words.some(word => word.includes(term))) score += 4;
      else if (term.length >= 4 && /\d/.test(term) && item.compact.includes(term)) score += 3;
      else if (term.length >= 4 && item.words.some(word => oneEditAway(term, word))) score += 1;
      else return [];
    }
    return [{ result: item.result, score }];
  }).sort((a, b) => b.score - a.score || a.result.title.localeCompare(b.result.title, 'pt'))
    .slice(0, limit).map(entry => entry.result);
}
