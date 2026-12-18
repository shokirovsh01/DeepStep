import {useRef,useState} from "react";
import {initial,valid} from "./fileState";

export function useFiles(key,language){
  const [loaded]=useState(()=>{
    try{
      const raw=localStorage.getItem(key);
      if(raw===null)return {state:initial(language),raw};
      const state=JSON.parse(raw);
      if(valid(state,language.id))return {state,raw};
    }catch{/* Keep existing storage intact. */}
    return {state:initial(language),blocked:true};
  });
  const last=useRef(loaded.raw);
  const [state,set]=useState(loaded.state);
  const [notice,say]=useState(loaded.blocked?"Хранилище недоступно. Скачай файл перед выходом.":loaded.raw?"Восстановлено на устройстве":"Сохранение в этом браузере");
  function update(next){
    set(next);
    try{
      if(loaded.blocked || localStorage.getItem(key)!==last.current)throw Error();
      const raw=JSON.stringify(next);
      localStorage.setItem(key,raw);
      last.current=raw;
      say("Сохранено на устройстве");
    }catch{say("Не сохранено. Проверь место и другие вкладки. Скачай текущий файл.")}
  }
  const file=state.files.find(f=>f.name===state.active);
  return {state,notice,update,file};
}

