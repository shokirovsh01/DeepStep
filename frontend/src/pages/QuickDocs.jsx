import {useEffect,useRef,useState} from "react";

const topics={
 python:[
  ["print","Вывод значения в консоль.","print(6 * 7)"],
  ["range","Числа от начала до границы, не включая её.","for i in range(1, 4):\n    print(i)"],
  ["len","Количество элементов или длина строки.","print(len('DeepStep'))"],
  ["append","Добавляет элемент в конец списка. Меняет сам список.","items = [1, 2]\nitems.append(3)\nprint(items)"],
  ["def","Объявление функции. Возврат результата через return.","def double(x):\n    return 2 * x\n\nprint(double(21))"],
  ["import","Импорт из соседнего файла helpers.py, в котором определена функция double.","from helpers import double\nprint(double(21))"],
  ["split","Разделяет строку по указанному символу.","print('a,b,c'.split(','))"],
  ["dict","Словарь связывает ключ и значение. get позволяет указать значение по умолчанию.","points = {'A': 5}\nprint(points.get('B', 0))"]
 ],
 javascript:[
  ["console.log","Вывод результата в консоль.","console.log(6 * 7);"],
  ["map","Создаёт новый массив, применяя функцию к каждому элементу.","console.log([1, 2, 3].map(x => x * 2));"],
  ["filter","Выбирает элементы, для которых условие истинно.","console.log([1, 2, 3].filter(x => x > 1));"],
  ["reduce","Объединяет элементы в итоговое значение. Здесь начальная сумма равна нулю.","console.log([1, 2, 3].reduce((sum, n) => sum + n, 0));"],
  ["function","Объявление функции с параметром.","function double(x) { return x * 2; }\nconsole.log(double(21));"],
  ["import","В соседнем helpers.js должна быть именованная экспортируемая функция double.","import {double} from './helpers.js';\nconsole.log(double(21));"],
  ["push","Добавляет элемент в массив и возвращает новую длину.","const a = [1];\na.push(2);\nconsole.log(a);"]
 ],
 cpp:[
  ["cout","Вывод в консоль. Нужен заголовок iostream.","#include <iostream>\nint main() { std::cout << 42; }"],
  ["vector","Динамический массив. push_back добавляет элемент в конец.","#include <vector>\n#include <iostream>\nint main() {\n  std::vector<int> a{1, 2};\n  a.push_back(3);\n  std::cout << a.size();\n}"],
  ["for","Цикл со счётчиком.","for (int i = 0; i < 3; ++i) { std::cout << i; }"]
 ],
 rust:[
  ["println","Печатает значение и перевод строки.","fn main() { println!(\"{}\", 42); }"],
  ["let","Ключевое слово mut разрешает изменение значения.","fn main() { let mut x = 1; x += 2; println!(\"{}\", x); }"],
  ["Vec","Растущий массив. push добавляет элемент.","let mut a = vec![1, 2];\na.push(3);\nprintln!(\"{:?}\", a);"]
 ],
 go:[
  ["Println","Вывод строки через пакет fmt.",'package main\nimport "fmt"\nfunc main() { fmt.Println(42) }'],
  ["range","Перебор индексов и значений среза.","for i, v := range []int{4, 5} { fmt.Println(i, v) }"],
  ["append","Добавляет элемент и возвращает обновлённый срез.","a := []int{1, 2}\na = append(a, 3)"]
 ],
 sql:[
  ["SELECT","Запрос значения без таблицы.","SELECT 6 * 7 AS answer;"],
  ["WHERE","Оставляет строки по условию.","WITH scores(n) AS (VALUES (4), (8)) SELECT n FROM scores WHERE n > 5;"],
  ["GROUP BY","Группирует строки перед подсчётом.","WITH t(x) AS (VALUES (1), (1), (2)) SELECT x, COUNT(*) FROM t GROUP BY x;"],
  ["JOIN","Соединяет строки по общему ключу.","SELECT * FROM (SELECT 1 AS id) a JOIN (SELECT 1 AS id) b ON a.id = b.id;"]
 ],
 web:[
  ["HTML","Кнопка с уникальным идентификатором.",'<button id="start">Старт</button>'],
  ["CSS","Центрирование содержимого с помощью Grid.","body { display: grid; min-height: 100vh; place-items: center; }"],
  ["addEventListener","Обработка нажатия на кнопку #start после загрузки HTML.","document.querySelector('#start')?.addEventListener('click', e => {\n  e.target.textContent = 'Готово';\n});"]
 ]
};

export default function QuickDocs({lang,storage}){
 const panel=useRef(null);
 const [query,search]=useState("");
 const [message,say]=useState("");
 const [saved,setSaved]=useState(()=>{
   try{
     const data=JSON.parse(localStorage.getItem(storage));
     if(Array.isArray(data))return data.filter(x=>Array.isArray(x)&&x.length===3&&x.every(y=>typeof y==="string"));
   }catch{ /* read-only browser */ }
   return [];
 });
 function persist(next){
   try{localStorage.setItem(storage,JSON.stringify(next));setSaved(next);say("Коллекция обновлена")}
   catch{say("Сохранить не удалось. Проверь место в браузере.")}
 }
 useEffect(()=>{
   function lookup(e){
     const el=e.target;
     if(e.key!=="F1"||!el.matches?.(".ds-code-input textarea"))return;
     e.preventDefault();
     const {value,selectionStart:a,selectionEnd:b}=el;
     const word=a===b?(value.slice(0,a).match(/\w+$/)?.[0]||"")+(value.slice(a).match(/^\w+/)?.[0]||""):value.slice(a,b);
     search(word.slice(0,60));say("");panel.current.open=true;
     panel.current.querySelector("input").focus();
   }
   document.addEventListener("keydown",lookup);
   return ()=>document.removeEventListener("keydown",lookup);
 },[]);
 const rows=[...saved,...topics[lang]].filter(row=>row.join(" ").toLowerCase().includes(query.trim().toLowerCase()));
 function save(){
   const el=[...document.querySelectorAll(".ds-code-input textarea")].find(x=>x.getClientRects().length);
   const code=el?.value.slice(el.selectionStart,el.selectionEnd)||el?.value;
   if(!code?.trim())return say("В редакторе пока нет кода.");
   if(saved.length>=30)return say("Сохранено 30 фрагментов. Удали ненужные.");
   const name=prompt("Название фрагмента",code.trim().split("\n")[0].slice(0,40))?.trim();
   if(!name)return;
   if(name.length>60||saved.some(row=>row[0]===name))return say("Нужно уникальное имя до 60 символов.");
   search("");persist([[name,"Мой фрагмент",code],...saved]);
 }
 return <details ref={panel} className="stats-card min-w-0 rounded-2xl p-4">
   <summary className="cursor-pointer font-semibold">Справка и мои фрагменты · {lang.toUpperCase()} · F1</summary>
   <div className="mt-3 flex flex-wrap items-center gap-3">
     <input aria-label="Поиск в справке" type="search" className="min-w-0 flex-1 rounded-xl border p-3" placeholder="Команда или описание" value={query} onChange={e=>search(e.target.value)}/>
     <button className="choice-pill" onClick={save}>＋ Сохранить фрагмент</button>
   </div>
   <p className="my-2 text-sm">Выдели код в редакторе или сохрани файл целиком. Фрагменты остаются в этом браузере. Не сохраняй пароли и ключи.</p>
   <p role="status">{message}</p>
   {!rows.length&&<button className="choice-pill" onClick={()=>search("")}>Ничего не найдено · Показать все</button>}
   <div className="mt-3 grid max-h-80 gap-3 overflow-auto sm:grid-cols-2">
     {rows.map(row=><article key={row[0]+row[1]} className="min-w-0 rounded-xl border border-slate-400/40 p-3 space-y-2">
       <strong className="break-all">{row[0]}</strong><p>{row[1]}</p>
       <pre className="max-h-40 overflow-auto rounded-lg bg-slate-950 p-3 text-sm text-slate-100">{row[2]}</pre>
       <button className="choice-pill" onClick={async()=>{
         try{await navigator.clipboard.writeText(row[2]);say("Скопировано · "+row[0])}
         catch{say("Выдели код в карточке и скопируй вручную.")}
       }}>Скопировать</button>
       {saved.includes(row)&&<button className="choice-pill" onClick={()=>{if(confirm("Удалить «"+row[0]+"»?"))persist(saved.filter(x=>x!==row))}}>Удалить</button>}
     </article>)}
   </div>
 </details>;
}
