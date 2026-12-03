import { useI18n } from "../context/useI18n";

const lessons = [
  ["algebra", /квадратн|дискриминант|quadratic|x\^2|x²/i, "Квадратные уравнения", "https://www.youtube.com/watch?v=fteQBEU2ktA"],
  ["algebra", /линейн|уравнен|equation|перенос.*числ/i, "Линейные уравнения", "https://www.youtube.com/watch?v=F7HCzEMTLqk"],
  ["physics", /параллельн|резистор|resistor|parallel.*circuit/i, "Параллельное соединение проводников", "https://www.youtube.com/watch?v=yGQ0cBCJ6ng"],
  ["physics", /скорост|движени|velocity|average speed|км\/ч/i, "Средняя скорость и единицы измерения", "средняя скорость движение физика 7 класс видеоурок"],
  ["chemistry", /массов.*дол|концентрац|масса раствора|mass (fraction|percentage)/i, "Массовая доля растворённого вещества", "https://www.youtube.com/watch?v=AuwOLczpKiI&t=814s"],
  ["chemistry", /моляр|г\/моль|количество вещества|molar|moles/i, "Молярная масса и решение задач", "https://interneturok.ru/h/biblioteka/khimiia/8-klass/molyarnaya-massa-molyarnii-ob_yom-reshenie-zadach/molyarnaya-massa-molyarnii-ob_yom-reshenie-zadach"],
  ["chemistry", /атом|коэффициент.*формул|count.*hydrogen/i, "Химические формулы и подсчёт атомов", "коэффициент и индекс химические формулы количество атомов видеоурок"],
  ["python", /python|undefined name|nameerror|pyflakes|список/i, "Учебник по Python", "https://docs.python.org/3/tutorial/"],
  ["javascript", /javascript|\bjs\b|promises|array/i, "Учебные материалы JavaScript", "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide"],
];

const subjects = {
  algebra: "алгебра", geometry: "геометрия", physics: "физика", chemistry: "химия",
  biology: "биология", ecology: "экология", astronomy: "астрономия", geography: "география",
  history: "история", literature: "литература", russian: "русский язык", english: "английский язык",
  tajik: "забони тоҷикӣ", music: "теория музыки", art: "изобразительное искусство",
  calculus: "математический анализ", "linear-algebra": "линейная алгебра", statistics: "статистика",
  probability: "теория вероятностей", "discrete-math": "дискретная математика", logic: "логика",
  economics: "экономика", "research-methods": "методы исследований", football: "правила футбола",
  basketball: "правила баскетбола", volleyball: "правила волейбола", swimming: "плавание",
  athletics: "лёгкая атлетика", chess: "шахматы", python: "Python", javascript: "JavaScript", web: "HTML и CSS",
};

function findLesson(subject, details) {
  const selected = lessons.find(([key, pattern]) => (!subject || key === subject) && pattern.test(details || ""));
  if (selected) {
    const [, , title, address] = selected;
    return address.startsWith("https://") ? { title, href: address } :
      { title, href: "https://www.youtube.com/results?search_query=" + encodeURIComponent(address), search: true };
  }
  if (!Object.hasOwn(subjects, subject)) return null;
  const title = subjects[subject];
  return { title, href: "https://www.youtube.com/results?search_query=" + encodeURIComponent(title + " урок"), search: true };
}

export default function LessonLink({ subject, details }) {
  const { t } = useI18n();
  const lesson = findLesson(subject, details);
  if (!lesson) return null;
  return <a href={lesson.href} target="_blank" rel="noopener noreferrer"
    className="inline-flex w-fit max-w-full flex-wrap items-baseline gap-x-2 rounded-lg border border-indigo-300 px-3 py-2 text-sm font-semibold text-indigo-800 hover:underline dark:border-indigo-700 dark:text-indigo-200">
    <span>{t(lesson.search ? "lesson.search" : "lesson.open")}</span>
    <span className="break-words font-normal">{lesson.title}</span><span aria-hidden="true">↗</span>
  </a>;
}
