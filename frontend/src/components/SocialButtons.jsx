import {useEffect, useRef, useState} from "react";
import {Link, useNavigate, useParams} from "react-router-dom";
import {SecondStep} from "./Security";
import {api} from "../api/client";
import {useAuth} from "../context/useAuth";

const pending = "deepstep.oidc";
const names = {google:"Google", telegram:"Telegram"};
const endpoint = link => link ? "/social-links/" : "/auth/social/";
const encode = bytes => btoa(String.fromCharCode(...bytes)).replaceAll("+","-").replaceAll("/","_").replace(/=+$/,"");

export default function SocialButtons({link=false, register=false, next}){
  const {user}=useAuth();
  const [config,setConfig]=useState(null);
  const [error,setError]=useState("");
  useEffect(()=>{
    const controller=new AbortController();
    api(endpoint(link),{auth:link,signal:controller.signal}).then(setConfig).catch(()=>{});
    return ()=>controller.abort();
  },[link]);

  async function start(provider){
    try{
      const {client_id,redirect_uri,authorize}=config.providers[provider];
      if(new URL(redirect_uri).origin!==location.origin) throw new Error();
      const state=encode(crypto.getRandomValues(new Uint8Array(32)));
      const verifier=encode(crypto.getRandomValues(new Uint8Array(32)));
      const hash=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(verifier));
      sessionStorage.setItem(pending,JSON.stringify({state,provider,verifier,register,link,
        account:link?user.username:null,expires:Date.now()+600000,next}));
      const params=new URLSearchParams({client_id,redirect_uri,state,response_type:"code",scope:"openid",
        code_challenge:encode(new Uint8Array(hash)),code_challenge_method:"S256"});
      location.assign(authorize+"?"+params);
    }catch{setError("Проверь адрес сайта и доступ к хранилищу браузера.");}
  }

  if(!config || !Object.keys(config.providers).length)return null;
  return <section className="grid gap-3 rounded-2xl border border-indigo-400/25 bg-indigo-400/5 p-4">
    <strong>{link?"Способы входа":register?"Быстрая регистрация":"Другие способы входа"}</strong>
    {link && <small>Привяжи только свой аккаунт. Через него можно будет входить в этот профиль.</small>}
    {Object.keys(config.providers).map(provider=>{
      const connected=config.linked.includes(provider);
      return <button key={provider} type="button" className="choice-pill flex justify-center gap-2 py-3"
        disabled={connected} onClick={()=>start(provider)}>
        <span aria-hidden="true">{connected?"✓":provider==="google"?"G":"➤"}</span>
        {connected?names[provider]+" подключён":(link?"Привязать ":register?"Регистрация через ":"Войти через ")+names[provider]}
      </button>;
    })}
    {error && <p role="alert">{error}</p>}
  </section>;
}

export function SocialCallback(){
  const {provider}=useParams();
  const navigate=useNavigate();
  const {user,loading,acceptLogin}=useAuth();
  const started=useRef(false);
  const [challenge,ask]=useState(null);
  const [error,setError]=useState("");
  useEffect(()=>{
    if(loading || started.current)return;
    started.current=true;
    async function finish(){
      const params=new URLSearchParams(location.search);
      history.replaceState(history.state,"",location.pathname);
      const flow=JSON.parse(sessionStorage.getItem(pending));
      if(!flow || flow.provider!==provider || flow.state!==params.get("state") ||
        flow.expires<Date.now() || (flow.link && flow.account!==user?.username)){
        setError("Сессия входа истекла. Начни заново в этой вкладке.");
        return;
      }
      sessionStorage.removeItem(pending);
      const code=params.get("code");
      if(!code){setError("Вход отменён. Можно повторить попытку.");return;}
      const data=await api(endpoint(flow.link),{method:"POST",auth:flow.link,
        body:{provider,code,verifier:flow.verifier,register:flow.register}});
      if(flow.link){navigate("/profile",{replace:true});return;}
      if(data.challenge){ask(data.challenge);return;}
      await acceptLogin(data);
      const next=typeof flow.next==="string" && /^\/[a-z0-9/-]+$/i.test(flow.next) &&
        !flow.next.startsWith("//") ? flow.next : "/";
      navigate(next,{replace:true});
    }
    finish().catch(e=>setError(e.data?.detail || "Не удалось завершить вход. Попробуй ещё раз."));
  },[provider,navigate,user,loading,acceptLogin]);
  if(challenge)return <SecondStep challenge={challenge} cancel={()=>navigate("/login")} done={async data=>{await acceptLogin(data);navigate("/",{replace:true})}}/>;
  return <div className="glass-panel mx-auto grid max-w-md gap-4 rounded-2xl p-6">
    {error?<><p role="alert">{error}</p><Link className="choice-pill" to={user?"/profile":"/login"}>Вернуться</Link></>:
      <p role="status">Подтверждаем вход…</p>}
  </div>;
}
