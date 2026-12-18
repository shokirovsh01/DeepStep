import {useEffect} from "react";
import {Link,useLocation} from "react-router-dom";
import {useAuth} from "../context/useAuth";
import {useI18n} from "../context/useI18n";
import LearningIcon from "./LearningIcon";

const pages=new Map([
 ["challenges",["nav.challenges","quiz"]],["daily",["daily.title","daily"]],
 ["notes",["nav.notes","written"]],["bookmarks",["nav.bookmarks","cards"]],
 ["study-tools",["nav.study-tools","studyTools"]],["language-lab",["nav.language-lab","languages"]],
 ["groups",["nav.groups","peerReview"]],["games",["nav.games","games"]],
 ["sandbox",["nav.sandbox","javascript"]],["assistant",["chat.title","assistant"]],
 ["statistics",["nav.statistics","progress"]],["my-work",["nav.my-work","homework"]],
 ["orbit",["orbit.personal","astronomy"]],["achievements",["nav.achievements","leaderboard"]],
 ["learning-goal",["nav.learning-goal","adaptive"]],["friends",["nav.friends","dialogues"]],
 ["review-cards",["nav.review-cards","cards"]],["exam",["exam.title","exam"]]
]);
function read(key){
 try{
   const list=JSON.parse(localStorage.getItem(key));
   return Array.isArray(list)?list.filter(id=>pages.has(id)).slice(0,4):[];
 }catch{return []}
}
export function RecordVisit(){
 const {pathname}=useLocation();
 const {user}=useAuth();
 const name=user?.username;
 useEffect(()=>{
   const id=pathname.split("/")[1];
   if(!name||!pages.has(id))return;
   const key="ds-recent:"+name;
   const list=[id,...read(key).filter(p=>p!==id)].slice(0,4);
   try{localStorage.setItem(key,JSON.stringify(list))}catch{/* Private browsing */}
 },[name,pathname]);
 return null;
}
export default function Recent(){
 const {t,lang}=useI18n();
 const {user}=useAuth();
 const list=user?read("ds-recent:"+user.username):[];
 if(!list.length)return null;
 return <section className="recent74"><h2>{lang==="en"?"Recently visited":lang==="tg"?"Охирин бахшҳо":"Недавние разделы"}</h2>
 <div>{list.map(id=>{
   const [title,icon]=pages.get(id);
   return <Link key={id} to={"/"+id}><LearningIcon name={icon} bare/>{t(title)}</Link>;
 })}</div></section>;
}
