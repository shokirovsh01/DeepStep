import {useId,useRef,useState} from "react";
import "./codeHints.css";

const words={
 python:"print input range len int float str bool list dict set tuple sum sorted max min enumerate zip map filter open abs round isinstance append split join strip replace lower upper items keys values format def class import from as return if else elif for in while break continue True False None and or not try except finally with lambda yield async await",
 javascript:"console document window function const let var if else return for while break continue try catch finally throw new class import export default async await true false null undefined Array Object Math Number String JSON Promise fetch setTimeout setInterval parseInt querySelector querySelectorAll getElementById createElement addEventListener appendChild textContent innerHTML classList style map filter reduce push join split includes length log",
 cpp:"include iostream vector string int double float char bool void auto const using namespace std cout cin endl printf scanf size_t return if else for while break continue switch case class struct template public private push_back sort main",
 go:"package main import fmt Println Printf Scanln func return if else range for switch case break continue var const type struct interface int string bool float64 make append len cap map defer go chan error nil true false",
 rust:"fn let mut impl struct enum match use pub crate mod return if else for in loop while break continue println format vec String Vec Option Some None Result Ok Err i32 u32 usize bool str push iter collect unwrap async await",
 sql:"SELECT FROM WHERE ORDER BY GROUP HAVING LIMIT OFFSET JOIN INNER LEFT RIGHT CROSS ON AS DISTINCT INSERT INTO VALUES UPDATE SET DELETE CREATE TABLE DROP ALTER ADD COLUMN PRIMARY KEY FOREIGN REFERENCES UNIQUE DEFAULT INTEGER REAL TEXT BLOB NOT NULL AND OR LIKE IN IS BETWEEN CASE WHEN THEN ELSE END COUNT SUM AVG MIN MAX ROUND COALESCE UNION ALL WITH RECURSIVE INDEX VIEW DESC ASC PRAGMA BEGIN COMMIT ROLLBACK",
 html:"div span p h1 h2 h3 h4 h5 h6 a button input form label textarea select option img br hr section article header footer main nav aside ul ol li table thead tbody tr th td strong em small pre code details summary canvas video audio html head body title meta style script",
 css:"display position color background background-color background-image border border-radius border-color box-shadow box-sizing width height max-width max-height min-height min-width margin margin-top margin-left margin-right margin-bottom padding padding-top padding-left padding-right padding-bottom font font-size font-weight font-family line-height text-align text-decoration letter-spacing white-space overflow flex flex-direction flex-wrap align-items align-content justify-content grid grid-template-columns gap cursor transition animation transform opacity z-index top right left bottom object-fit"
};
const templates={
 python:{print:"print(|)",input:"input(|)",range:"range(|)",len:"len(|)",def:"def |():\n    pass",for:"for i in range(|):\n    pass",if:"if |:\n    pass"},
 javascript:{console:"console.log(|);",log:"log(|)",function:"function |() {\n  \n}",querySelector:'querySelector("|")',getElementById:'getElementById("|")',addEventListener:'addEventListener("|", () => {});'},
 sql:{SELECT:"SELECT | FROM ",CREATE:"CREATE TABLE | (id INTEGER PRIMARY KEY);",INSERT:"INSERT INTO | VALUES ();",ORDER:"ORDER BY |",GROUP:"GROUP BY |",COUNT:"COUNT(|)"},
 cpp:{include:"include <|>",main:"main() {\n  |\n  return 0;\n}"},
 go:{Println:"Println(|)",func:"func |() {\n\n}"},
 rust:{println:'println!("|");',fn:"fn |() {\n\n}"}
};
const cssValues="flex grid inline inline-block block none center start end space-between space-around column row wrap absolute relative fixed sticky hidden auto pointer transparent solid bold white black red blue green inherit cover contain";
function suggestions(lang,src,pos,manual,extra){
 const left=src.slice(0,pos);
 const token=left.match(lang==="css"?/[\w-]+$/:/\w+$/)?.[0]||"";
 const before=left.slice(0,pos-token.length);
 if(!manual&&!token&&!before.endsWith(".")&&!(lang==="html"&&before.endsWith("<")))return;
 if(/^\d/.test(token))return;
 const attr=lang==="html"&&/<[\w-]+\s[^<>]*$/.test(before);
 const value=lang==="css"&&/:[^;{}]*$/.test(before);
 const members={
   python:"append extend insert remove pop sort reverse split join strip replace lower upper items keys values get",
   javascript:"map filter reduce forEach find includes push pop slice length split join trim log warn error",
   cpp:"size empty begin end push_back pop_back clear find",
   rust:"len iter push pop clone unwrap contains",
   go:"Println Printf Sprintf Errorf",
 };
 const methods=before.endsWith(".")?members[lang]?.split(" ")||[]:[];
 const builtins=(attr?"class id style title href type src alt name value placeholder aria-label":value?cssValues:words[lang]).split(" ");
 const local=lang==="html"||lang==="css"?[]:[...extra,...src.slice(0,50000).matchAll(/[a-zA-Z_]\w*/g)].map(m=>typeof m==="string"?m:m[0]).filter(w=>w!==token);
 const list=[...new Set([...methods,...builtins,...local])].filter(w=>w.toLowerCase().startsWith(token.toLowerCase())).slice(0,7);
 if(!list.length)return;
 const items=list.map(name=>{
   let insert=Object.hasOwn(templates[lang]||{},name)?templates[lang][name]:name;
   if(methods.includes(name)&&name!=="length")insert=name+"(|)";
   if(lang==="html"){
     const open=before.endsWith("<")?"":"<";
     insert=attr?name+'="|"':before.endsWith("</")?name+">":open+name+">"+("img input hr br meta".split(" ").includes(name)?"":"|</"+name+">");
   }
   if(lang==="css"&&!value)insert=name+": |;";
   if(src[pos]==="("||src[pos]===":"||src[pos]===">")insert=name;
   return {name,insert};
 });
 return {items,start:pos-token.length,end:pos};
}

function anchor(el,pos,count){
 const style=getComputedStyle(el);
 const mirror=document.createElement("div");
 for(const k of ["font","lineHeight","letterSpacing","padding","tabSize","wordBreak","textTransform"])mirror.style[k]=style[k];
 Object.assign(mirror.style,{position:"fixed",visibility:"hidden",left:0,top:0,width:el.clientWidth+"px",boxSizing:"border-box",whiteSpace:"pre-wrap",overflowWrap:"break-word"});
 mirror.textContent=el.value.slice(0,pos);
 const mark=document.createElement("span");
 mark.textContent="|";mirror.append(mark);
 document.body.append(mirror);
 const x=mark.offsetLeft-el.scrollLeft,y=mark.offsetTop-el.scrollTop;
 mirror.remove();
 const height=Math.min(210,count*36+8);
 const below=el.getBoundingClientRect().top+y+26;
 const flip=below+height>(window.visualViewport?.height||innerHeight)&&y>height;
 return {left:Math.max(0,Math.min(x,el.clientWidth-290)),top:flip?y-height:y+25};
}

export default function CodeInput({lang,extra=[],onChange,onKeyDown,...props}){
 const ref=useRef(null);
 const id=useId();
 const [menu,set]=useState(null);
 function open(el,manual=false){
   if(el.readOnly||el.selectionStart!==el.selectionEnd)return set(null);
   const next=suggestions(lang,el.value,el.selectionStart,manual,extra);
   set(next?{...next,index:0,position:anchor(el,next.end,next.items.length)}:null);
 }
 function accept(i){
   const el=ref.current;
   const {insert}=menu.items[i];
   const text=insert.replace("|","");
   const next=el.value.slice(0,menu.start)+text+el.value.slice(menu.end);
   set(null);
   if(el.maxLength>=0&&next.length>el.maxLength)return;
   const cursor=menu.start+(insert.includes("|")?insert.indexOf("|"):text.length);
   onChange({target:{value:next}});
   el.focus();
   requestAnimationFrame(()=>{if(ref.current===el&&el.value===next)el.setSelectionRange(cursor,cursor)});
 }
 function keys(e){
   if(e.nativeEvent.isComposing)return;
   if((e.ctrlKey||e.metaKey)&&e.key==="Enter"){set(null);onKeyDown?.(e);return}
   if(e.ctrlKey&&e.code==="Space"){e.preventDefault();open(e.currentTarget,true);return}
   if(menu&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
     if(e.key==="ArrowDown"||e.key==="ArrowUp"){
       e.preventDefault();
       const n=menu.items.length;
       const index=(menu.index+(e.key==="ArrowDown"?1:-1)+n)%n;
       set({...menu,index});document.getElementById(id+index)?.scrollIntoView({block:"nearest"});return;
     }
     if(e.key==="Enter"||e.key==="Tab"&&!e.shiftKey){e.preventDefault();accept(menu.index);return}
     if(e.key==="Escape"){e.preventDefault();set(null);return}
   }
   set(null);onKeyDown?.(e);
 }
 return <div className="ds-code-input">
  <textarea {...props} ref={ref} autoCapitalize="off" autoCorrect="off" autoComplete="off"
    aria-autocomplete="list" aria-controls={menu?id:undefined} aria-activedescendant={menu?id+menu.index:undefined}
    onChange={e=>{onChange(e);if(!e.nativeEvent.isComposing)open(e.target)}}
    onKeyDown={keys} onBlur={()=>set(null)} onPointerDown={()=>set(null)} onScroll={()=>set(null)}/>
  {menu&&<div id={id} role="listbox" aria-label="Подсказки кода" className="ds-hints" style={menu.position}>
   {menu.items.map(({name,insert},i)=><div key={name} id={id+i} role="option" aria-selected={i===menu.index}
     onPointerDown={e=>e.preventDefault()} onClick={()=>accept(i)}>
     <b>{name}</b><small>{insert===name?lang:insert.replace("|","…").split("\n")[0]}</small></div>)}
  </div>}
 </div>
}