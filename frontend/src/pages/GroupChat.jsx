import {GroupMentor} from "./Lumi";
import VoiceRoom from "../components/VoiceRoom";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../api/client";
import LiveChat, { PresenceLabel } from "../components/LiveChat";
import PageIntro from "../components/PageIntro";
import { useAuth } from "../context/useAuth";
import { useI18n } from "../context/useI18n";

export default function GroupChat() {
  const { groupId } = useParams();
  const { user, loading } = useAuth();
  if (loading) return <p role="status">Загружаю чат…</p>;
  if (!user) return <Link className="choice-pill" to="/login" state={{ next: "/groups/" + groupId + "/chat" }}>Войти для просмотра чата</Link>;
  return <Room key={user.username + ":" + groupId} id={groupId} username={user.username} />;
}

function Room({ id, username }) {
  const { lang } = useI18n();
  const [title, setTitle] = useState("");
  const [members, setMembers] = useState(null);
  const [failed, setFailed] = useState(false);
  const room = "/practice/groups/" + id + "/";
  const endpoint = room + "chat/";

  useEffect(() => {
    const controller = new AbortController();
    api(room, { signal: controller.signal }).then((group) => {
      if (!controller.signal.aborted) setTitle(group.title);
    }).catch(() => {});
    function refreshPeople() {
      api(endpoint + "members/", { signal: controller.signal }).then((list) => {
        if (!controller.signal.aborted) { setMembers(list); setFailed(false); }
      }).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    }
    refreshPeople();
    const timer = window.setInterval(refreshPeople, 25000);
    return () => { controller.abort(); window.clearInterval(timer); };
  }, [endpoint, room]);

  return <div className="mx-auto max-w-5xl space-y-4">
    <Link to={"/groups/" + id} className="choice-pill inline-flex">← К группе</Link>
    <PageIntro title="Чат группы" description={title || undefined} tone="blue" icon="peerReview" />
    {members&&<GroupMentor groupId={id} endpoint={endpoint}/>}
    <Link className="choice-pill inline-flex" to={"/groups/"+id+"/community?tab=messages"}>Поиск сообщений и избранное</Link>
    {members&&<VoiceRoom kind="group" id={id}/>}
    <div className="grid min-w-0 gap-4 md:grid-cols-[minmax(0,1fr)_minmax(12rem,16rem)]">
      <LiveChat endpoint={endpoint} socketPath={"/ws/chess/chat/group/" + id + "/"} username={username} lang={lang} />
      <aside className="glass-panel space-y-2 rounded-2xl p-4">
        <h2 className="font-bold">Участники</h2>
        {failed && <p role="status" className="text-sm">Статусы пока недоступны.</p>}
        <ul className="max-h-80 space-y-2 overflow-y-auto">
          {members?.map((member) => <li key={member.username} className="border-b border-slate-400/30 pb-2">
            <strong className="block break-words">{member.username}</strong>
            <small><PresenceLabel online={member.online} lastSeen={member.last_seen_at} lang={lang} /></small>
          </li>)}
        </ul>
      </aside>
    </div>
  </div>;
}

