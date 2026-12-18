export const tables = [
  {name:"pilots",columns:["id","name","xp"],values:[[1,"Мира",140],[2,"Али",60],[3,"Зара",220],[4,"Тим",100],[5,"Лея",60]]},
  {name:"flights",columns:["id","pilot_id","planet","minutes"],values:[[1,1,"Марс",45],[2,3,"Венера",30],[3,1,"Венера",20],[4,2,"Марс",50],[5,3,"Марс",35],[6,4,"Земля",15]]}
];
export const tasks=[
  ["SELECT","Покажи только имя и опыт каждого пилота в столбцах name, xp.","После SELECT перечисли два столбца через запятую.","SELECT name, xp FROM pilots"],
  ["WHERE","Выведи имена пилотов с опытом от 100 XP включительно.","Для нижней границы используй >=.","SELECT name FROM pilots WHERE xp >= 100"],
  ["ORDER BY","Выведи name и xp двух самых опытных пилотов. Начни с лучшего. При равенстве выбирай меньший id.","Сортируй по xp DESC, id и ограничь число строк через LIMIT.","SELECT name,xp FROM pilots ORDER BY xp DESC,id LIMIT 2",true],
  ["DISTINCT","Перечисли планеты, на которых были пилоты, без повторов.","DISTINCT убирает повторяющиеся строки.","SELECT DISTINCT planet FROM flights"],
  ["SUM","Сколько минут суммарно длились полёты на Марс? Выведи одно число.","Отфильтруй строки по planet = 'Марс' и сложи minutes.","SELECT SUM(minutes) FROM flights WHERE planet='Марс'"],
  ["GROUP BY","Выведи планету и количество полётов на неё для каждой планеты.","Сгруппируй по planet и посчитай строки через COUNT(*).","SELECT planet,COUNT(*) FROM flights GROUP BY planet"],
  ["HAVING","Выведи pilot_id и сумму минут для пилотов, налетавших строго больше 50 минут.","HAVING проверяет итог каждой группы после GROUP BY.","SELECT pilot_id,SUM(minutes) FROM flights GROUP BY pilot_id HAVING SUM(minutes)>50"],
  ["JOIN","Покажи имя пилота и планету для каждого полёта по возрастанию id полёта.","Свяжи pilots.id и flights.pilot_id. В сортировке укажи имя таблицы.","SELECT p.name,f.planet FROM flights f JOIN pilots p ON p.id=f.pilot_id ORDER BY f.id",true],
  ["LEFT JOIN","Найди имена пилотов без полётов.","Начни с pilots и проверь, где после LEFT JOIN идентификатор полёта равен NULL.","SELECT p.name FROM pilots p LEFT JOIN flights f ON p.id=f.pilot_id WHERE f.id IS NULL"],
  ["Подзапрос","Выведи имена тех, у кого опыт выше среднего по всем пилотам.","Сравни xp со средним значением AVG(xp) из вложенного SELECT.","SELECT name FROM pilots WHERE xp>(SELECT AVG(xp) FROM pilots)"]
];
