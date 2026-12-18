import {useEffect, useState} from "react";
import {api} from "../api/client";

const endpoint = "/notifications/push/";
const supported = window.isSecureContext && "serviceWorker" in navigator &&
  "PushManager" in window && "Notification" in window && !window.deepStepAndroid;

export default function PushSettings(){
  const [key,setKey] = useState("");
  const [enabled,setEnabled] = useState(false);
  const [busy,setBusy] = useState(true);
  const [error,setError] = useState("");

  useEffect(()=>{
    if(!supported) return;
    let active=true;
    async function init(){
      const config=await api(endpoint);
      const reg=await navigator.serviceWorker.getRegistration("/");
      const sub=await reg?.pushManager.getSubscription();
      const status=sub && await api(endpoint,{method:"POST",body:{action:"status",endpoint:sub.endpoint}});
      if(active){
        setKey(config.key);
        setEnabled(Boolean(status?.enabled));
      }
    }
    init().catch(()=>{if(active)setError("Не удалось проверить подписку. Обнови страницу.");})
      .finally(()=>{if(active)setBusy(false);});
    return ()=>{active=false;};
  },[]);

  async function toggle(){
    setBusy(true);
    setError("");
    try{
      if(!enabled && await Notification.requestPermission()!=="granted"){
        setError("Разреши уведомления в настройках сайта.");
        return;
      }
      if(import.meta.env.DEV) await navigator.serviceWorker.register("/push-worker.js");
      const reg=await Promise.race([navigator.serviceWorker.ready,
        new Promise((_,reject)=>setTimeout(()=>reject(new Error()),12000))]);
      let sub=await reg.pushManager.getSubscription();
      if(enabled){
        if(sub){
          await api(endpoint,{method:"POST",body:{action:"disable",endpoint:sub.endpoint}});
          await sub.unsubscribe();
        }
        setEnabled(false);
      }else{
        const bytes=Uint8Array.from(atob(key.replace(/-/g,"+").replace(/_/g,"/")+"="),c=>c.charCodeAt(0));
        if(sub && String(new Uint8Array(sub.options.applicationServerKey))!==String(bytes)){
          await sub.unsubscribe();
          sub=null;
        }
        sub ??= await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes});
        await api(endpoint,{method:"POST",body:{action:"enable",endpoint:sub.endpoint}});
        setEnabled(true);
      }
    }catch{
      setError("Не удалось изменить подписку. Проверь разрешения браузера и подключение.");
    }finally{setBusy(false);}
  }

  return <section className="glass-panel grid gap-3 rounded-2xl p-5">
    <h2 className="text-lg font-bold">Уведомления на этом устройстве</h2>
    {!supported ? <p>Открой сайт в браузере с поддержкой Push. На iPhone добавь сайт на экран «Домой» и открой оттуда.</p> :
      <>
        <p>Получай сигнал о новых событиях, даже когда вкладка закрыта. Текст сообщений останется внутри DeepStep.</p>
        {key || enabled ? <button disabled={busy} className="choice-pill w-fit" onClick={toggle}>
          {busy?"Подожди…":enabled?"Отключить Push":"Включить Push"}
        </button> : !error && <small>{busy?"Проверяю подписку…":"Сервер пока не настроен для Push."}</small>}
        {error && <p role="alert">{error}</p>}
      </>}
  </section>;
}
