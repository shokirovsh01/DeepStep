import {useEffect,useState} from "react";
import {api} from "../api/client";
const endpoint="/plans/";
const post=(body,path=endpoint)=>api(path,{method:"POST",body});
const date=value=>new Date(value).toLocaleString("ru");
function usePlan(){
 const [plan,set]=useState(null),[issue,warn]=useState("");
 useEffect(()=>{
   let active=true,seq=0;
   async function read(){
     const ticket=++seq;
     try{
       const result=await api(endpoint);
       if(active&&ticket===seq){set(result);warn("")}
     }catch{if(active&&ticket===seq)warn("Не удалось обновить тариф.")}
   }
   read();
   const timer=setInterval(()=>{if(!document.hidden)read()},60000);
   window.addEventListener("focus",read);
   window.addEventListener("planchange",read);
   return ()=>{active=false;clearInterval(timer);window.removeEventListener("focus",read);window.removeEventListener("planchange",read)}
 },[]);
 useEffect(()=>{
   if(!plan?.ends)return;
   const delay=new Date(plan.ends).getTime()-Date.now();
   if(delay>60000||delay<0)return;
   const timer=setTimeout(reload,delay+100);
   return ()=>clearTimeout(timer);
 },[plan]);
 return {plan,issue};
}
function reload(){window.dispatchEvent(new Event("planchange"))}

export {usePlan,reload,post,date,endpoint};
