import {useEffect,useRef,useState} from "react";
import {websocketUrl,getAccessToken,tryRefresh} from "../api/client";

export function usePair(room,open,tab,refresh){
  const [live,status]=useState(false),[peer,update]=useState(null);
  const socket=useRef(null),position=useRef({});
  useEffect(()=>{position.current={section:tab,line:0}},[tab]);
  function send(){
    if(position.current.section!=="voyage"&&socket.current?.readyState===1)socket.current.send(JSON.stringify(position.current));
  }
  function cursor(input){
    position.current={section:tab,line:input.value.slice(0,input.selectionStart).split("\n").length};
    send();
  }
  useEffect(()=>{
    if(!open)return;
    let stopped=false,retry,away,beat,attempt=0;
    function connect(){
      if(stopped)return;
      const ws=new WebSocket(websocketUrl("/ws/chess/pair/"+room+"/"));
      socket.current=ws;
      ws.onopen=()=>ws.send(JSON.stringify({token:getAccessToken()}));
      ws.onmessage=event=>{
        if(stopped)return;
        const data=JSON.parse(event.data);
        if(data.type==="ready"){
          status(true);attempt=0;send();beat=setInterval(send,6000);
        }
        if(data.type==="changed")refresh.current?.();
        if(data.type==="cursor"){
          update(data);clearTimeout(away);away=setTimeout(()=>update(null),14500);
        }
      };
      ws.onclose=async event=>{
        if(stopped)return;
        clearInterval(beat);status(false);update(null);
        if(event.code===4403){refresh.current?.();return}
        if(event.code===4401&&attempt===0)await tryRefresh();
        if(!stopped)retry=setTimeout(connect,Math.min(15000,900*2**attempt++));
      };
    }
    connect();
    return ()=>{stopped=true;clearInterval(beat);clearTimeout(retry);clearTimeout(away);socket.current?.close();status(false);update(null)};
  },[open,room,refresh]);
  return {live,peer,cursor};
}
