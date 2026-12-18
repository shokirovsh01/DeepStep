export const tasks=[
 ["Сумма квадратов","Верни сумму квадратов чисел от 1 до n.",[[0,0],[1,1],[3,14],[5,55],[10,385]]],
 ["Чётные цифры","Сколько чётных цифр в неотрицательном числе n? Ноль тоже цифра.",[[0,1],[31,0],[124,2],[808,3],[1346,2]]],
 ["Числа Фибоначчи","Верни n-е число. F(0) = 0, F(1) = 1.",[[0,0],[1,1],[2,1],[7,13],[12,144]]],
 ["Делители","Верни количество положительных делителей n.",[[1,1],[2,2],[9,3],[12,6],[25,3]]],
 ["Сумма цифр","Верни сумму цифр неотрицательного n.",[[0,0],[3,3],[19,10],[123,6],[9002,11]]],
 ["Степень двойки","Верни 1, если n — степень двойки, иначе 0.",[[0,0],[1,1],[3,0],[16,1],[30,0]]],
 ["Факториал","Вычисли n! Для нуля ответ равен 1.",[[0,1],[1,1],[3,6],[5,120],[8,40320]]]
];

export function instrument(source){
 const lines=source.split("\n");
 const out=["def __ds_line(n, scope):","    print('@@DS', n, str({k:repr(v)[:60] for k,v in scope.items() if not k.startswith('__')})[:240])"];
 lines.forEach((line,i)=>{
   const text=line.trim();
   if(!text||text.startsWith("#"))return;
   if(/^(class|try|except|finally|with|import|from|async|@)\b/.test(text)||/'''|"""|\\$/.test(text))
     throw Error("Используй простые выражения, функции, условия и циклы. Для полного запуска открой песочницу.");
   if(!/^(elif\b|else\s*:)/.test(text))out.push(line.match(/^\s*/)[0]+"__ds_line("+(i+1)+", locals())");
   out.push(line);
 });
 return out.concat("__ds_line(0, globals())").join("\n");
}

export function initial(){
 return {cwd:"/",dirs:["/"],files:{"/main.py":'print("Hello, DeepStep!")',"/Dockerfile":'FROM python:3.12-slim\nCOPY main.py /main.py\nCMD ["python", "/main.py"]'},
   git:false,stage:{},commits:[],images:{},containers:{},seq:0};
}
function path(s,name="."){
 const parts=[];
 for(const segment of (name.startsWith("/")?name:s.cwd+"/"+name).split("/")){
   if(segment==="..")parts.pop();
   else if(segment&&segment!==".")parts.push(segment);
 }
 return "/"+parts.join("/");
}
function parent(p){return p.slice(0,p.lastIndexOf("/"))||"/"}
function check(ok,message){if(!ok)throw Error(message)}
export function terminal(s,line){
 const [cmd,a,b,c,...rest]=line.trim().split(/\s+/);
 const file=path(s,a);
 const read=p=>{check(Object.hasOwn(s.files,p),"Файл не найден: "+p);return s.files[p]};
 function put(p,text){
   check(s.dirs.includes(parent(p))&&!s.dirs.includes(p),"Проверь путь");
   s.files[p]=text;
 }
 if(cmd==="pwd")return s.cwd;
 if(cmd==="cd"){check(s.dirs.includes(file),"Нет каталога");s.cwd=file;return file}
 if(cmd==="ls"){
   check(s.dirs.includes(file),"Нет каталога");
   return [...s.dirs,...Object.keys(s.files)].filter(p=>p!=="/"&&parent(p)===file).map(p=>p.split("/").at(-1)+(s.dirs.includes(p)?"/":"")).join("  ")||"Пусто";
 }
 if(cmd==="mkdir"){
   check(a&&s.dirs.includes(parent(file))&&!s.dirs.includes(file)&&!Object.hasOwn(s.files,file),"Проверь имя каталога");
   s.dirs.push(file);return file;
 }
 if(cmd==="cat")return read(file);
 if(cmd==="touch"&&a){put(file,s.files[file]??"");return file}
 if(cmd==="echo"){
   const m=line.trim().match(/^echo\s+(.+?)\s+(>>?)\s+(\S+)$/);
   if(!m)return line.slice(5);
   const p=path(s,m[3]);
   put(p,(m[2]===">>"?(s.files[p]||""):"")+m[1]+"\n");return p;
 }
 if(cmd==="git"){
   if(a==="init"){s.git=true;return "Создан репозиторий · main"}
   check(s.git,"Сначала git init");
   const prev=s.commits.at(-1)?.files||{};
   if(a==="add"){
     check(b,"Укажи файл или точку");
     const p=path(s,b);
     if(b===".")Object.assign(s.stage,Object.fromEntries(Object.entries(s.files).filter(([k])=>k.startsWith(p==="/"?"/":p+"/"))));
     else s.stage[p]=read(p);
     return Object.keys(s.stage).join(", ");
   }
   if(a==="status")return Object.keys(s.files).map(p=>p+" · "+(Object.hasOwn(s.stage,p)?(s.stage[p]===s.files[p]?"в индексе":"изменён после добавления"):prev[p]===s.files[p]?"чисто":"не добавлен")).join("\n");
   if(a==="commit"){
     check(b==="-m"&&c,"git commit -m описание");
     check(Object.keys(s.stage).some(p=>prev[p]!==s.stage[p]),"Нет новых изменений в индексе");
     const message=[c,...rest].join(" ");
     s.commits.push({message,files:{...prev,...s.stage}});s.stage={};return "main #"+s.commits.length+" "+message;
   }
   if(a==="log")return s.commits.map((v,i)=>"#"+(i+1)+" "+v.message).reverse().join("\n")||"Нет коммитов";
   if(a==="show"){const revision=s.commits[Number(b)-1];check(revision,"Укажи номер коммита");return JSON.stringify(revision.files,null,2)}
 }
 if(cmd==="docker"){
   if(a==="build"){
     check(b==="-t"&&/^[a-z][a-z0-9-]{0,30}$/.test(c||"")&&rest[0]===".","docker build -t demo .");
     const recipe=read(path(s,"Dockerfile")).trim().split(/\r?\n/);
     check(recipe.length===3&&/^FROM python:[\w.-]+$/.test(recipe[0])&&recipe[1]==="COPY main.py /main.py"&&recipe[2]==='CMD ["python", "/main.py"]',"Ожидаются FROM python:версия, COPY main.py /main.py и CMD [\"python\", \"/main.py\"]");
     s.images[c]={code:read(path(s,"main.py")),base:recipe[0].slice(5)};return "Собран образ "+c;
   }
   if(a==="images")return Object.keys(s.images).join("\n")||"Нет образов";
   if(a==="run"){
     check(Object.hasOwn(s.images,b),"Сначала собери образ");
     const id=++s.seq;s.containers[id]={name:b,state:"запуск",log:""};
     return {code:s.images[b].code,id};
   }
   if(a==="ps")return Object.entries(s.containers).map(([id,v])=>id+" "+v.name+" "+v.state).join("\n")||"Нет контейнеров";
   if(a==="logs"){check(Object.hasOwn(s.containers,b),"Укажи номер контейнера");return s.containers[b].log}
 }
 throw Error("Неизвестная учебная команда. Сверься с примерами.");
}

export function rest(rows,method,path,body,id){
 const m=path.match(/^\/items(?:\/(\d+))?\/?$/);
 if(!m)return [404,"Путь не найден"];
 const key=Number(m[1]),item=rows.find(r=>r.id===key);
 if(m[1]&&!item)return [404,"Запись не найдена"];
 if(method==="GET")return [200,item||rows];
 if(method==="DELETE"&&item)return [204,null,rows.filter(r=>r!==item)];
 if(method==="POST"&&!item||["PUT","PATCH"].includes(method)&&item){
   let obj;try{obj=JSON.parse(body)}catch{return [400,"Некорректный JSON"]}
   if(!obj||Array.isArray(obj)||typeof obj!=="object")return [400,"Нужен объект"];
   const result={...(method==="PATCH"?item:{}),...obj,id:item?.id??id};
   if(typeof result.name!=="string"||!result.name.trim())return [422,"Поле name обязательно"];
   return item?[200,result,rows.map(r=>r===item?result:r)]:[201,result,[...rows,result]];
 }
 return [405,"Метод не подходит этому пути"];
}
