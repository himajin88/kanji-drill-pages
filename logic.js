export const MAX = 100;
export const IDIOM = 'idiom_reading';
export const MIXED = 'mixed_reading';
export const READING = 'reading';
export const isIdiom = q => q.group === 'idiom' || q.kind === IDIOM;

export function filterBank(bank, group, kind, difficulty = 'all') {
  return bank.filter(q => q.group !== 'advanced' &&
    (group !== 'all' || difficulty !== 'hard' || /^(grade[4-6]|idiom)$/.test(q.group)) && (group === 'all' || group === 'random' ||
    (group === 'idiom' ? isIdiom(q) : q.group === group)) &&
    (kind === MIXED || (kind === IDIOM ? isIdiom(q) : !isIdiom(q))));
}

export function shuffle(items, random = Math.random) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function interleave(regular, idioms, limit, interval) {
  const out = [];
  let i = 0, j = 0;
  while (out.length < limit && (i < regular.length || j < idioms.length)) {
    if (j < idioms.length && (i >= regular.length || (out.length + 1) % interval === 0)) {
      out.push(idioms[j++]);
    } else {
      out.push(regular[i++]);
    }
  }
  return out;
}

export function selectQuestions(bank, { group, kind, order, count, difficulty }, selected = []) {
  const pool = filterBank(bank, group, kind, difficulty);
  if (order === 'manual') {
    const ids = new Set(selected);
    const chosen = pool.filter(q => ids.has(q.id));
    if (!ids.size || ids.size > MAX || chosen.length !== ids.size) return [];
    return chosen;
  }
  const limit = count === 'all' ? MAX : Math.min(MAX, Number(count));
  const sequence = order === 'random' ? shuffle(pool) : pool;
  if (kind !== MIXED || group === 'idiom') return sequence.slice(0, limit);
  return interleave(sequence.filter(q => !isIdiom(q)), sequence.filter(isIdiom), limit, 5);
}

export function challengeQuestions(bank, group) {
  if (group === 'advanced') return bank.filter(q => q.group === 'advanced').slice(0, 30);
  if (group === 'all-v2') {
    const sets = Array.from({ length: 6 }, (_, i) => {
      const questions = filterBank(bank, 'grade' + (i + 1), MIXED);
      return [...questions.filter(q => !isIdiom(q)).slice(-4), ...questions.filter(isIdiom).slice(-1)];
    });
    if (sets.some(set => set.length !== 5)) return [];
    return Array.from({ length: 5 }, (_, i) => sets.map(set => set[i])).flat();
  }
  const unique = items => [...new Map(items.map(q => [q.prompt, q])).values()];
  const pool = filterBank(bank, group, MIXED);
  const idioms = unique(pool.filter(isIdiom));
  if (group === 'idiom') return idioms.slice(0, 30);
  const regular = unique(pool.filter(q => !isIdiom(q)));
  if (regular.length < 20 || idioms.length < 10) return [];
  return interleave(regular.slice(0, 20), idioms.slice(0, 10), 30, 3);
}

const kana = s => s.normalize('NFKC').trim().replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
export function grade(questions, answers) {
  return questions.map((q, i) => {
    const input = typeof answers[i] === 'string' ? kana(answers[i]) : '';
    return { question: q, input, correct: Boolean(input) && q.answers.some(x => kana(x) === input) };
  });
}

export function better(a, b) {
  return !b || a.score > b.score || (a.score === b.score && a.ms < b.ms);
}