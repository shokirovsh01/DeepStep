import {useEffect,useState} from "react";
import {Link,useParams} from "react-router-dom";
import QRCode from "qrcode";
import {api} from "../api/client";
import "./certificate.css";

export default function Certificate(){
  const {code}=useParams();
  return <Verification key={code} code={code}/>;
}

function Verification({code}){
  const [data,setData]=useState(null);
  const [error,setError]=useState("");
  const [qr,setQr]=useState("");
  const [notice,setNotice]=useState("");
  const url=window.location.origin+"/certificate/"+code;
  useEffect(()=>{
    const controller=new AbortController();
    async function verify(){
      try{
        const row=await api("/practice/certificates/"+encodeURIComponent(code)+"/",{auth:false,signal:controller.signal});
        if(row.id!==code)throw Error();
        const image=await QRCode.toDataURL(url,{width:360,margin:4,errorCorrectionLevel:"M"});
        if(!controller.signal.aborted){setData(row);setQr(image)}
      }catch(e){
        if(!controller.signal.aborted)setError(e.status===404?"Сертификат не найден или отозван.":"Не удалось проверить сертификат. Проверь соединение и обнови страницу.");
      }
    }
    verify();
    return ()=>controller.abort();
  },[code,url]);
  async function copy(){
    try{await navigator.clipboard.writeText(url);setNotice("Ссылка скопирована.")}
    catch{setNotice(url)}
  }
  return <main className="cert-screen">
    <meta name="robots" content="noindex,nofollow"/>
    <meta name="referrer" content="no-referrer"/>
    <title>Проверка сертификата · DeepStep</title>
    {data?<article className="cert-paper">
      <header><strong>✦ DeepStep</strong><span>✓ Подтверждено DeepStep</span></header>
      <h1>Сертификат</h1><p>о прохождении курса</p>
      <h2>{data.recipient}</h2>
      <p>Все тесты курса «{data.course}» завершены.</p>
      <footer><div><strong>Уроков · {data.lessons}</strong>
        <p>Выдан {new Date(data.issued_at).toLocaleDateString("ru-RU",{timeZone:"Asia/Dushanbe",dateStyle:"long"})}</p>
        <small>{data.id}</small>
        <p>Отсканируй QR-код для проверки</p></div>
        <img src={qr} width="144" height="144" alt="QR-код для проверки сертификата"/>
      </footer>
    </article>:<p role="status">{error||"Проверяем сертификат…"}</p>}
    <nav>{data&&<><button onClick={()=>window.print()}>Печать / PDF</button><button onClick={copy}>Копировать ссылку</button></>}
      <Link to="/">В DeepStep →</Link></nav>
    <p role="status">{notice}</p>
  </main>;
}
