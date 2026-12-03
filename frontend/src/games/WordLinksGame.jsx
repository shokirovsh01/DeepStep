import { useState } from "react";
import { useI18n } from "../context/useI18n";
import { sameCells, shuffled } from "./miniGameRules";
import "./miniChallenges.css";

const decks = {
  "ru": [
    [
      {
        "topic": "Птицы",
        "entries": [
          "Сова",
          "Грач",
          "Сокол",
          "Голубь"
        ]
      },
      {
        "topic": "Инструменты",
        "entries": [
          "Скрипка",
          "Труба",
          "Арфа",
          "Флейта"
        ]
      },
      {
        "topic": "Планеты",
        "entries": [
          "Венера",
          "Марс",
          "Уран",
          "Юпитер"
        ]
      }
    ],
    [
      {
        "topic": "Деревья",
        "entries": [
          "Берёза",
          "Дуб",
          "Сосна",
          "Клён"
        ]
      },
      {
        "topic": "Мера времени",
        "entries": [
          "Сутки",
          "Минута",
          "Неделя",
          "Месяц"
        ]
      },
      {
        "topic": "Металлы",
        "entries": [
          "Железо",
          "Медь",
          "Олово",
          "Цинк"
        ]
      }
    ],
    [
      {
        "topic": "Водоёмы",
        "entries": [
          "Океан",
          "Море",
          "Озеро",
          "Пруд"
        ]
      },
      {
        "topic": "Геометрические фигуры",
        "entries": [
          "Круг",
          "Квадрат",
          "Треугольник",
          "Трапеция"
        ]
      },
      {
        "topic": "Шахматные фигуры",
        "entries": [
          "Ферзь",
          "Король",
          "Слон",
          "Ладья"
        ]
      }
    ]
  ],
  "en": [
    [
      {
        "topic": "Birds",
        "entries": [
          "Owl",
          "Sparrow",
          "Falcon",
          "Pigeon"
        ]
      },
      {
        "topic": "Musical instruments",
        "entries": [
          "Violin",
          "Trumpet",
          "Harp",
          "Flute"
        ]
      },
      {
        "topic": "Planets",
        "entries": [
          "Venus",
          "Mars",
          "Uranus",
          "Jupiter"
        ]
      }
    ],
    [
      {
        "topic": "Trees",
        "entries": [
          "Birch",
          "Oak",
          "Pine",
          "Maple"
        ]
      },
      {
        "topic": "Units of time",
        "entries": [
          "Day",
          "Minute",
          "Week",
          "Month"
        ]
      },
      {
        "topic": "Metals",
        "entries": [
          "Iron",
          "Copper",
          "Tin",
          "Zinc"
        ]
      }
    ],
    [
      {
        "topic": "Bodies of water",
        "entries": [
          "Ocean",
          "Sea",
          "Lake",
          "Pond"
        ]
      },
      {
        "topic": "Geometric shapes",
        "entries": [
          "Circle",
          "Square",
          "Triangle",
          "Trapezoid"
        ]
      },
      {
        "topic": "Chess pieces",
        "entries": [
          "Queen",
          "King",
          "Bishop",
          "Rook"
        ]
      }
    ]
  ],
  "tg": [
    [
      {
        "topic": "Парандаҳо",
        "entries": [
          "Бум",
          "Зоғ",
          "Шоҳин",
          "Кабӯтар"
        ]
      },
      {
        "topic": "Асбобҳои мусиқӣ",
        "entries": [
          "Скрипка",
          "Карнай",
          "Арфа",
          "Най"
        ]
      },
      {
        "topic": "Сайёраҳо",
        "entries": [
          "Зуҳра",
          "Миррих",
          "Уран",
          "Муштарӣ"
        ]
      }
    ],
    [
      {
        "topic": "Дарахтон",
        "entries": [
          "Тӯс",
          "Булут",
          "Санавбар",
          "Заранг"
        ]
      },
      {
        "topic": "Воҳидҳои вақт",
        "entries": [
          "Шабонарӯз",
          "Дақиқа",
          "Ҳафта",
          "Моҳ"
        ]
      },
      {
        "topic": "Филизҳо",
        "entries": [
          "Оҳан",
          "Мис",
          "Қалъагӣ",
          "Рӯҳ"
        ]
      }
    ],
    [
      {
        "topic": "Обанборҳои табиӣ ва сунъӣ",
        "entries": [
          "Уқёнус",
          "Баҳр",
          "Кӯл",
          "Ҳавз"
        ]
      },
      {
        "topic": "Шаклҳои геометрӣ",
        "entries": [
          "Доира",
          "Мураббаъ",
          "Секунҷа",
          "Трапетсия"
        ]
      },
      {
        "topic": "Муҳраҳои шоҳмот",
        "entries": [
          "Фарзин",
          "Шоҳ",
          "Фил",
          "Рух"
        ]
      }
    ]
  ]
};

function makeBoard(groups) {
  return shuffled(groups.flatMap((group, category) => group.entries.map((word, index) => ({
    id: category * 4 + index, word, category,
  }))));
}

function WordBoard({ lang }) {
  const { t } = useI18n();
  const pack = decks[lang] || decks.ru;
  const [deck, setDeck] = useState(0);
  const [board, setBoard] = useState(() => makeBoard(pack[0]));
  const [category, setCategory] = useState(null);
  const [picked, setPicked] = useState([]);
  const [matched, setMatched] = useState([]);
  const [lives, setLives] = useState(3);
  const [miss, setMiss] = useState(false);
  const groups = pack[deck];
  const won = matched.length === groups.length;
  const done = won || lives === 0;

  function restart() {
    const next = (deck + 1) % pack.length;
    setDeck(next);
    setBoard(makeBoard(pack[next]));
    setCategory(null);
    setPicked([]);
    setMatched([]);
    setLives(3);
    setMiss(false);
  }

  function check() {
    const expected = board.filter((cell) => cell.category === category).map((cell) => cell.id);
    if (sameCells(picked, expected)) {
      setMatched([...matched, category]);
      setCategory(null);
      setMiss(false);
    } else {
      setLives(lives - 1);
      setMiss(true);
    }
    setPicked([]);
  }

  return <div className="mini-board stats-card">
    <p className="mini-instructions">{t("mini.links.instructions")}</p>
    <div className="mini-meter"><span>{t("mini.links.lives")} {lives}/3</span><span>{t("mini.links.pick")} {picked.length}/4</span></div>
    <div className="mini-actions" role="group" aria-label={t("mini.links.choose")}>
      {groups.map((group, index) => <button type="button" className="choice-pill" key={group.topic}
        aria-pressed={category === index || matched.includes(index)} disabled={done || matched.includes(index)}
        onClick={() => { setCategory(index); setPicked([]); setMiss(false); }}>
        {matched.includes(index) && "✓ "}{group.topic}
      </button>)}
    </div>
    {matched.map((index) => <div key={index} className="mini-solved">
      <strong>{groups[index].topic}</strong> · {groups[index].entries.join(", ")}
    </div>)}
    {!done && <div className="mini-word-grid">
      {board.filter((cell) => !matched.includes(cell.category)).map(({ id, word }) => <button type="button"
        key={id} className="choice-pill" aria-pressed={picked.includes(id)}
        disabled={category === null || (picked.length >= 4 && !picked.includes(id))}
        onClick={() => {
          setMiss(false);
          setPicked(picked.includes(id) ? picked.filter((item) => item !== id) : [...picked, id]);
        }}>{word}</button>)}
    </div>}
    <p role="status">{won ? t("mini.success") : done ? t("mini.links.lost") :
      miss ? t("mini.tryAgain") : category === null ? t("mini.links.choose") : groups[category].topic}</p>
    {done ? <button type="button" className="choice-pill w-fit" onClick={restart}>{t("mini.next")}</button> :
      <button type="button" className="choice-pill w-fit" onClick={check} disabled={picked.length !== 4}>{t("mini.check")}</button>}
  </div>;
}

export default function WordLinksGame() {
  const { lang } = useI18n();
  return <WordBoard key={lang} lang={lang} />;
}
