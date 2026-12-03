import bank from "./offlineBank.json";

export const subjects = bank.map(({ id, name, questions }) => ({
  id, name, questions: questions.map(([prompt, options, correct, explanation], index) => ({
    id: id + "-" + index, subject: id, prompt, options, correct, explanation,
  })),
}));
export const questions = Object.fromEntries(subjects.flatMap((subject) => subject.questions.map((question) => [question.id, question])));
const storageKey = "deepstep-offline-v1";

export function loadStudy() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (saved?.attempts && saved?.bags && typeof saved.notes === "string") return saved;
  } catch { /* Start with an empty local notebook. */ }
  return { attempts: {}, bags: {}, notes: "", round: null };
}

export function saveStudy(study) {
  localStorage.setItem(storageKey, JSON.stringify(study));
}

function shuffle(items) {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index--) {
    const selected = Math.floor(Math.random() * (index + 1));
    [result[index], result[selected]] = [result[selected], result[index]];
  }
  return result;
}

export function startRound(study, subject, review = false) {
  let pool = subject.questions.map(({ id }) => id);
  if (review) pool = pool.filter((id) => study.attempts[id]?.missed);
  if (!pool.length) return study;
  const saved = review ? [] : (study.bags[subject.id] || []).filter((id) => pool.includes(id));
  const size = Math.min(5, pool.length);
  const chosen = saved.slice(0, size);
  let bag = saved.slice(size);
  if (chosen.length < size) {
    bag = shuffle(pool.filter((id) => !chosen.includes(id)));
    chosen.push(...bag.splice(0, size - chosen.length));
  }
  return {
    ...study,
    bags: review ? study.bags : { ...study.bags, [subject.id]: bag },
    round: { subject: subject.id, ids: chosen, index: 0, answers: [], review },
  };
}

export function answerQuestion(study, selected) {
  const { round } = study;
  if (!round || round.answers.length !== round.index || !round.ids[round.index]) return study;
  const id = round.ids[round.index];
  const correct = selected === questions[id].correct;
  const current = study.attempts[id];
  return {
    ...study,
    attempts: { ...study.attempts, [id]: {
      count: (current?.count || 0) + 1,
      correct: (current?.correct || 0) + Number(correct),
      missed: !correct,
    } },
    round: { ...round, answers: [...round.answers, selected] },
  };
}
