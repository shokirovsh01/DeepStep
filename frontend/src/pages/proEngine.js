export function frames(kind,n){
 if(kind==="memory"){
  const a=[n],b=a,c=[...a],steps=[];
  function take(line,note,vars){
   const ids=new Map();
   const rows=Object.entries(vars).map(([name,value])=>{
    if(!ids.has(value))ids.set(value,"#"+(ids.size+1));
    return name+" → "+ids.get(value)+"  "+JSON.stringify(value);
   });
   steps.push({line,note,rows});
  }
  take("a = ["+n+"]","Создан список. Номера объектов условные.",{a});
  take("b = a","Оба имени указывают на один объект.",{a,b});
  take("c = a[:]","Срез создаёт отдельный список.",{a,b,c});
  b.push(n+1);
  take("b.append("+(n+1)+")","Изменение видно через a и b. Копия c сохранила прежнее значение.",{a,b,c});
  return steps;
 }
 const rows=[],steps=[];
 function fact(x){
  rows.push("fact("+x+")");
  steps.push({line:"fact("+x+")",note:x?"Добавляем вызов в стек.":"Базовый случай. 0! = 1.",rows:[...rows]});
  const result=x?x*fact(x-1):1;
  rows.pop();
  steps.push({line:"return "+result,note:x?"Возвращаем произведение "+x+" × "+(result/x)+".":"Возвращаем единицу.",rows:[...rows]});
  return result;
 }
 fact(n);
 return steps;
}

export function route(method,path,request,actual){
 if(!/^\/[a-z]+\/\{id\}$/.test(path))return "Шаблон пути должен иметь вид /items/{id}";
 const base=path.slice(0,-4);
 if(!request.startsWith(base)||!request.slice(base.length)||request.slice(base.length).includes("/"))return "404 · Маршрут не найден";
 if(actual!==method)return "405 · Метод не разрешён";
 const id=request.slice(base.length);
 if(!/^-?\d+$/.test(id)||!Number.isSafeInteger(Number(id)))return "422 · Нужен целочисленный id в допустимом диапазоне";
 return "200 · "+JSON.stringify({id:Number(id)});
}

export function githubPath(url){
 const u=new URL(url);
 const parts=u.pathname.split("/").slice(1);
 if(u.protocol!=="https:"||u.hostname!=="github.com"||parts.length<5||parts[2]!=="blob"||!parts.at(-1).endsWith(".py")||parts.some(p=>!p||/%2f/i.test(p)))throw Error();
 return "https://raw.githubusercontent.com/"+[...parts.slice(0,2),...parts.slice(3)].join("/");
}
