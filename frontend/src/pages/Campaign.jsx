import {useState} from "react";
import {Link} from "react-router-dom";
import "./campaign.css";

const models={scout:"Разведчик",atlas:"Атлас",comet:"Комета"};
const clock=t=>new Date(t*1000).toLocaleTimeString("ru-RU");
export default function Campaign({d,i,busy,send,pick}){
 const [partner,select]=useState(0);
 const {war:w,nodes,at,trip,clan}=d;
 const n=nodes[i], b=n.battle;
 const pact=w.partners.find(x=>x.id===n.owner?.id)?.status==="peace";
 const peer=w.partners.find(x=>x.id===partner)??w.partners.find(x=>x.status==="received")??w.partners[0];
 const act=(op,model)=>send(op,{model,sector:i,target:n.owner?.id,other:peer?.id,week:w.week,version:w.version});
 const attack=!b&&w.chief&&n.owner&&n.owner.id!==clan&&!pact&&n.cooldown<=d.now;
 return <section className="campaign51">
 <article>
 <small>ОРБИТАЛЬНЫЙ ФРОНТ　 /　 {n.name}</small>
 <h2>{b?"Битва за систему":pact?"Перемирие":n.cooldown>d.now?"Защита до "+clock(n.cooldown):"Командование"}</h2>
 {nodes.map((s,j)=>s.battle&&j!==i&&<button disabled={busy} key={j} onClick={()=>pick(j)}>⚔ {s.name} · {s.battle.red} : {s.battle.blue}</button>)}
 {b&&<><p>{b.attacker}　{b.red} : {b.blue}　{b.defender}</p>
 <meter min="0" max={b.red+b.blue} value={b.red} aria-label="Сила атаки"/>
 <p>В бою · {b.count}　До {clock(b.end)}</p></>}
 {(attack||b?.join)?(trip||at!==i?<p>Для участия пристыкуйся в системе {n.name}.</p>:<>
 <p>{attack?"Атаковать владение альянса «"+n.owner.title+"»":"Поддержать свой альянс"} · 1 топливо</p>
 {Object.entries(w.ships).map(([k,v])=><button key={k} disabled={busy||!d.stock.fuel} onClick={()=>act(attack?"attack":"reinforce",k)}>{attack?"Атака":"Подкрепление"} · {models[k]} +{v}</button>)}
 {(!Object.keys(w.ships).length||!d.stock.fuel)&&<Link to="/orbit/economy">Нужны свободный корабль и топливо →</Link>}</>):!b&&<p>Глава альянса может атаковать чужую систему после посадки. Свободные территории занимают за XP тестов.</p>}
 <p>Бой длится 5 минут. Один корабль на участника, сила равна уровню двигателя плюс один. При ничьей побеждает защита. Победителю +25 влияния, системе 15 минут защиты.</p>
 </article>
 <article><small>СОВЕТ АЛЬЯНСОВ</small><h2>Дипломатия</h2>
 {!clan?<Link to="/clans">Открыть кланы →</Link>:!peer?<p>Пока нет других альянсов.</p>:<>
 <select aria-label="Другой альянс" value={peer.id} onChange={e=>select(+e.target.value)}>{w.partners.map(x=><option key={x.id} value={x.id}>{x.title}{x.status==="received"?" · предложение":x.status==="peace"?" · мир":""}</option>)}</select>
 <p>{{none:"Нет договора",sent:"Ожидаем ответа",received:"Предложено перемирие",peace:"Действует перемирие"}[peer.status]} · Договор запрещает взаимные атаки до конца недели.</p>
 {!w.chief?<p>Договоры заключает глава альянса.</p>:peer.status==="none"?<button data-peace disabled={busy} onClick={()=>act("offerPeace")}>Предложить мир</button>:peer.status!=="peace"&&<>
 {peer.status==="received"&&<button data-accept disabled={busy} onClick={()=>act("acceptPeace")}>Принять</button>}
 <button disabled={busy} onClick={()=>act("cancelPeace")}>{peer.status==="sent"?"Отозвать":"Отклонить"}</button></>}</>}
 <h3>Итоги боёв</h3>{!w.history.length&&<p>На этой неделе завершённых боёв пока нет.</p>}
 {w.history.map(h=><p key={h.sector+"-"+h.end}>{nodes[h.sector].name} · {h.attacker} {h.red} : {h.blue} {h.defender} · Победа — {h.winner}</p>)}</article>
 </section>
}
