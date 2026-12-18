import {useState} from "react";
import {cleanPath,openFile,closeFile,renameFile,tree,extensions} from "./fileState";
import "./fileDock.css";

function Branch({dir,active,select}){
  return <ul>{[...dir].map(([label,item])=><li key={label}>
    {typeof item==="string"?
      <button type="button" aria-pressed={item===active} onClick={()=>select(item)} title={item}>{label}</button>:
      <details open><summary>{label}</summary><Branch dir={item} active={active} select={select}/></details>}
  </li>)}</ul>;
}

export function FileDock({state,notice,change,lang,running,file}){
  const [action,choose]=useState("");
  const [problem,warn]=useState("");
  function start(next){choose(next);warn("")}
  function apply(next){start("");change(next)}
  function submit(e){
    e.preventDefault();
    try{
      const rename=action==="rename";
      const names=state.files.map(f=>f.name).filter(n=>!rename||n!==state.active);
      const name=cleanPath(new FormData(e.currentTarget).get("path"),lang,names);
      if(rename) apply(renameFile(state,name));
      else apply(openFile({...state,files:[...state.files,{name,code:""}]},name));
    }catch(err){warn(err.message)}
  }
  function download(){
    const a=document.createElement("a");
    a.href=URL.createObjectURL(new Blob([file.code],{type:"text/plain;charset=utf-8"}));
    a.download=file.name.split("/").at(-1);
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  }
  return <fieldset className="file-dock" disabled={running}>
    <div className="file-actions">
      <strong>Файлы · {state.files.length}/40</strong>
      <button disabled={state.files.length>=40} onClick={()=>start("add")}>＋ Файл</button>
      <button onClick={()=>start("rename")}>Переименовать</button>
      <button onClick={download}>Скачать</button>
      <button className="file-remove" disabled={state.files.length===1} onClick={()=>{
        if(confirm("Удалить файл «"+file.name+"» с этого устройства?"))apply(closeFile(state,file.name,true));
      }}>Удалить</button>
    </div>
    {action && <form key={action} onSubmit={submit} className="file-actions">
      <input name="path" required maxLength={100} autoFocus aria-label="Путь к файлу"
        defaultValue={action==="rename"?file.name:""} placeholder={"src/example."+extensions[lang]}/>
      <button type="submit">{action==="rename"?"Применить":"Создать"}</button>
      <button type="button" onClick={()=>start("")}>Отмена</button>
      <small>Для новой папки укажи путь через /</small>
      {problem&&<p role="alert">{problem}</p>}
    </form>}
    <div className="file-layout">
      <details open={state.files.length>1}><summary>Проводник</summary>
        <Branch dir={tree(state.files)} active={file.name} select={n=>apply(openFile(state,n))}/>
      </details>
      <div className="file-open">
        <nav aria-label="Открытые файлы">{state.tabs.map(n=><span key={n}>
          <button aria-pressed={n===state.active} onClick={()=>apply(openFile(state,n))}>{n}</button>
          {state.tabs.length>1&&<button aria-label={"Закрыть "+n} onClick={()=>apply(closeFile(state,n))}>×</button>}
        </span>)}</nav>
        <small role="status">{notice}</small>
        <small>Запуск с активного файла · Ctrl + Enter</small>
        {lang==="python"||lang==="javascript"?<details>
          <summary>Как подключить другой файл?</summary>
          <p>{lang==="python"?"Создай helpers.py и добавь функцию. В main.py импортируй её по имени.":"Создай helpers.js и экспортируй функцию. В main.js укажи путь относительно текущего файла."}</p>
          <pre className="overflow-auto p-2">{lang==="python"?
            "# helpers.py\ndef double(x):\n    return x * 2\n\n# main.py\nfrom helpers import double\nprint(double(21))":
            "// helpers.js\nexport const double = x => x * 2;\n\n// main.js\nimport { double } from './helpers.js';\nconsole.log(double(21));"}</pre>
        </details>:<small>Для этого языка запускается только один файл.</small>}
      </div>
    </div>
  </fieldset>;
}
