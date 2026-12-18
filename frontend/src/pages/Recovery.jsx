import {useState} from "react";
import {Link,useLocation} from "react-router-dom";
import {api} from "../api/client";
import {useAuth} from "../context/useAuth";
import PageIntro from "../components/PageIntro";

export default function Recovery(){
  const {hash}=useLocation();
  return <RecoveryForm key={hash} hash={hash}/>;
}

function RecoveryForm({hash}){
  const {user,logout}=useAuth();
  const match=/^#(\d+)\/([a-z0-9]+-[a-z0-9]+)$/i.exec(hash);
  const [busy,setBusy]=useState(false);
  const [done,setDone]=useState(false);
  const [error,setError]=useState("");
  const [show,reveal]=useState(false);
  const invalid=hash&&!match;
  async function submit(event){
    event.preventDefault();
    if(busy)return;
    const form=event.currentTarget;
    const fields=new FormData(form);
    const password=fields.get("password");
    if(match&&fields.get("again")!==password){setError("Пароли не совпадают.");return}
    setBusy(true);setError("");
    try{
      await api(match?"/auth/recovery/confirm/":"/auth/recovery/",{
        auth:false,method:"POST",body:match?{uid:match[1],token:match[2],password}:{email:fields.get("email").trim()}
      });
      form.reset();
      if(match){
        window.history.replaceState(window.history.state,"",location.pathname);
        if(user)logout();
      }
      setDone(true);
    }catch(e){
      setError(e.status===429?"Слишком много попыток. Повтори через 10 минут.":e.status===503?
        "Почтовая служба временно недоступна. Попробуй позже.":e.data?.detail||e.data?.email?.[0]||"Не удалось выполнить запрос. Проверь соединение.");
    }finally{setBusy(false)}
  }
  return <div className="entry74 recovery76"><div>
    <PageIntro title={match||invalid?"Новый пароль":"Восстановление доступа"} description={match?"Придумай новый пароль для DeepStep.":"Ссылка для смены пароля действует 30 минут."}/>
    <section className="glass-panel rounded-3xl p-6">
      {invalid?<p role="alert">Ссылка повреждена. Запроси новую.</p>:done?
       <p role="status">{match?"Пароль изменён. Войди с новым паролем.":"Если адрес связан с аккаунтом, на него придёт письмо. Проверь также папку «Спам»."}</p>:
       <form onSubmit={submit}>
        {match?<>
          <label>Новый пароль<input name="password" type={show?"text":"password"} autoComplete="new-password" required minLength={8} maxLength={256}/></label>
          <small>От 8 символов. Не используй только цифры или имя пользователя.</small>
          <label>Повтори пароль<input name="again" type={show?"text":"password"} autoComplete="new-password" required minLength={8} maxLength={256}/></label>
          <label className="reveal74"><input type="checkbox" checked={show} onChange={e=>reveal(e.target.checked)}/>Показать пароли</label>
        </>:<label>Почта аккаунта<input type="email" name="email" autoComplete="email" required maxLength={254} placeholder="name@example.com"/></label>}
        {error&&<p role="alert">{error}</p>}
        <button className="gradient-btn" disabled={busy}>{busy?"Подожди…":match?"Сохранить пароль":"Получить ссылку"}</button>
       </form>}
      {hash&&!done&&<Link className="reset-link" to="/reset-password" replace>Запросить новую ссылку</Link>}
      {done&&!match&&<button className="reset-link" onClick={()=>setDone(false)}>Указать другой адрес</button>}
      <Link className="reset-link" to="/login" replace>Вернуться ко входу →</Link>
    </section>
  </div></div>;
}
