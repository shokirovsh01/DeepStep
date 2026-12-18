import {useEffect,useState} from "react";
import {api} from "../api/client";

function device(agent){
  const os=/iPhone|iPad|Android|Windows|Macintosh|Linux/i.exec(agent)?.[0];
  const browser=["Edg","Firefox","SamsungBrowser","Chrome","Safari"].find(b=>agent.includes(b));
  return [browser==="Edg"?"Edge":browser,os].filter(Boolean).join(" · ")||"Другое устройство";
}

export default function Security(){
  const [data,set]=useState(null),[error,warn]=useState(""),[busy,lock]=useState(false);
  const [setup,show]=useState(null),[codes,save]=useState(null);
  const path="/security/";
  useEffect(()=>{api(path).then(set).catch(e=>warn(e.message));},[]);
  async function send(action,body={}){
    lock(true);warn("");
    try{
      const result=await api(path,{method:"POST",body:{action,...body}});
      if(result.secret){
        show(result);
        const qr=await import("qrcode");
        const image=await qr.default.toDataURL("otpauth://totp/DeepStep:"+result.label+"?secret="+result.secret+"&issuer=DeepStep");
        show({...result,image});
      }else{
        show(null);save(result.codes||null);
      }
      set(await api(path));
    }catch(e){warn(e.message)}finally{lock(false)}
  }
  function submit(e){
    e.preventDefault();
    const form=e.currentTarget;
    const action=e.nativeEvent.submitter?.value;
    if(!action)return;
    if(["disable","rotate"].includes(action)&&!confirm("Старые резервные коды перестанут работать. Завершить другие сеансы и продолжить?"))return;
    send(action,Object.fromEntries(new FormData(form)));
    form.reset();
  }
  const button="choice-pill px-4 py-3 text-sm";
  return <details className="glass-panel rounded-2xl p-4 sm:p-6 min-w-0">
    <summary className="cursor-pointer font-bold">Безопасность · 2FA и устройства {data?.enabled?"✓":""}</summary>
    {data&&<div className="grid gap-4 mt-4 text-sm">
      <strong>Двухфакторная авторизация {data.enabled?"включена":"выключена"}</strong>
      {codes&&<div className="rounded-xl p-4 border border-teal-400/50">
        Сохрани одноразовые резервные коды отдельно от телефона. Они показываются один раз.
        <div className="grid grid-cols-2 gap-2 my-3">{codes.map(c=><code key={c}>{c}</code>)}</div>
        <button className={button} onClick={()=>save(null)}>Коды сохранены</button>
      </div>}
      {!data.password&&!data.enabled?<p>Сначала установи пароль для аккаунта.</p>:
      <form className="grid gap-3" onSubmit={submit}>
        {setup&&<><p>В приложении-аутентификаторе отсканируй QR или введи ключ вручную.</p>
          {setup.image&&<img alt="QR для приложения-аутентификатора" src={setup.image}/>}
          <code className="break-all select-all">{setup.secret}</code></>}
        {data.enabled||setup?<><label>{data.enabled?"Код приложения или резервный код":"Шестизначный код из приложения"}
          <input required className="block w-full mt-2 p-3 rounded-xl bg-transparent border" name="code" autoComplete="one-time-code"/></label>
          {data.enabled?<><small>Осталось резервных кодов · {data.remaining}</small>
            <button disabled={busy} className={button} value="rotate">Обновить резервные коды</button>
            <button disabled={busy} className={button} value="disable">Отключить 2FA</button></>:
            <button disabled={busy} className={button} value="enable">Включить и выйти на других устройствах</button>}</>:
          <><label>Текущий пароль
            <input required type="password" name="password" autoComplete="current-password" className="block w-full mt-2 p-3 rounded-xl bg-transparent border"/></label>
          <button disabled={busy} className={button} value="setup">Настроить через приложение</button></>}
      </form>}
      {error&&<p role="alert">{error}</p>}
      <strong>Активные сеансы · {data.devices.length}</strong>
      {data.devices.map(d=><div className="flex flex-wrap justify-between items-center gap-2 border-b border-indigo-400/25 pb-3" key={d.id}>
        <div>{device(d.agent)}<br/><small>Активность · {new Date(d.seen).toLocaleString()}</small></div>
        {d.id===data.current?<b>Этот сеанс</b>:<button disabled={busy} className={button} onClick={()=>send("revoke",{id:d.id})}>Завершить</button>}
      </div>)}
      {data.devices.length>1&&<button disabled={busy} className={button} onClick={()=>send("others")}>Выйти на остальных устройствах</button>}
      <details><summary className="cursor-pointer">История входов · последние 30 попыток</summary>
        {data.history.map(d=><p className="my-3" key={d.id}>{d.success?"Успешно":"Отказ"} · {device(d.agent)} · {d.method.replace("password","Пароль")}<br/><small>{new Date(d.created).toLocaleString()}</small></p>)}
      </details>
    </div>}
    {!data&&<p>{error||"Загрузка…"}</p>}
  </details>
}

export function SecondStep({challenge,done,cancel}){
  const [error,warn]=useState(""),[busy,lock]=useState(false);
  async function submit(e){
    e.preventDefault();lock(true);
    try{
      const code=new FormData(e.currentTarget).get("code");
      await done(await api("/auth/second/",{auth:false,method:"POST",body:{code,challenge}}));
    }catch(e){warn(e.message)}finally{lock(false)}
  }
  return <form onSubmit={submit} className="glass-panel rounded-3xl p-6 grid gap-4 max-w-md mx-auto">
    <h2 className="text-xl font-bold">Подтверди вход</h2>
    <label>Код из приложения или резервный код
      <input required autoFocus name="code" autoComplete="one-time-code" className="block w-full mt-2 p-3 rounded-xl border bg-transparent"/></label>
    <small>На подтверждение есть 5 минут. Каждый код работает один раз.</small>
    {error&&<p role="alert">{error}</p>}
    <button className="choice-pill p-3" disabled={busy}>Войти</button>
    <button type="button" disabled={busy} onClick={cancel}>Начать заново</button>
  </form>
}
