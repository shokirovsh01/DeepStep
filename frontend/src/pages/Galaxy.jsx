import {useLook} from "./usePrefs";
import PlanetFinder from "./PlanetFinder";
import useSkyStyle from "./useSkyStyle";
import MeteorField from "./MeteorField";
import Winter from "../components/Winter";
import SpaceRadio from "../components/SpaceRadio";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import nebula from "../assets/deepstep-nebula.webp";
import LearningIcon from "../components/LearningIcon";
import NotificationBell from "../components/NotificationBell";
import { useAuth } from "../context/useAuth";
import { useI18n } from "../context/useI18n";
import { galaxyCopy, hasSeenGalaxy, markGalaxySeen, systems } from "./galaxyData";
import GalaxyFlight, { flightDuration } from "./GalaxyFlight";
import "./galaxy.css";
import "./celestial.css";
import GalaxyVoyage from "./GalaxyVoyage";



export default function Galaxy(){
  const {look}=useLook();
  const {lang,t}=useI18n();
  const {user}=useAuth();
  const copy=galaxyCopy(lang);
  if(!look.lite&&look.motion!=="off")return <FlightMap key={String(look.forceMotion)} calm={look.motion==="calm"}/>;
  return <main className="map33">
    <header><Link to="/dashboard">{copy.dashboard}</Link><Link to="/universe">Universe</Link><Link to="/personal#design">Оформление</Link></header>
    <h1>{copy.map}</h1>
    <nav>{systems.map((s,i)=><Link key={s.id} to={"/galaxy/"+s.id} style={{"--planet":s.color}}>
      <i aria-hidden="true"/><small>0{i+1}</small><strong>{copy[s.title]||t(s.title)}</strong>
    </Link>)}</nav>
    {user?.is_staff&&<Link to="/admin-statistics">{copy.admin}</Link>}
    <Link to="/flight">Свободный полёт →</Link>
  </main>;
}

function FlightMap({calm}) {
  const {look,update:changeLook}=useLook();
  const motionPreference=look.forceMotion?"not all":"(prefers-reduced-motion: reduce)";
  const { user } = useAuth();
  const { lang, t } = useI18n();
  const copy = galaxyCopy(lang);
  const sky = useSkyStyle();


  const [reducedMotion, setReducedMotion] = useState(() => window.matchMedia(motionPreference).matches);
  const [playing, setPlaying] = useState(() => !calm && !hasSeenGalaxy() && !window.location.hash && !window.matchMedia(motionPreference).matches);
  const [hasFlown, setHasFlown] = useState(false);
  const skyRef = useRef(null);
  const [expanded,expand]=useState(false);
  const header=useRef(null);
  const more=useRef(null);
  useEffect(()=>{
    if(!expanded)return;
    const outside=e=>{if(!header.current?.contains(e.target))expand(false)};
    const escape=e=>{
      if(e.key==="Escape"&&!header.current?.querySelector("dialog[open]")){
        expand(false);
        more.current?.focus();
      }
    };
    document.addEventListener("pointerdown",outside);
    document.addEventListener("keydown",escape);
    return ()=>{
      document.removeEventListener("pointerdown",outside);
      document.removeEventListener("keydown",escape);
    };
  },[expanded]);
  const skipRef = useRef(null);


  const settle = useCallback(() => {
    markGalaxySeen();
    setPlaying(false);
    setHasFlown(true);
  }, []);

  useEffect(() => {
    const anchor = document.getElementById(window.location.hash.slice(1));
    if (anchor) anchor.scrollIntoView({ behavior: "instant" });
    else window.scrollTo({ top: 0, behavior: "instant" });
  }, []);

  useEffect(() => {
    const query = window.matchMedia(motionPreference);
    function update() {
      setReducedMotion(query.matches);
      if (query.matches) settle();
    }
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, [settle,motionPreference]);

  useEffect(() => {
    if (!playing) return;
    skipRef.current?.focus({ preventScroll: true });
    const timeout = window.setTimeout(settle, flightDuration);
    return () => window.clearTimeout(timeout);
  }, [playing, settle]);



  function moveSky(event) {
    if (playing || calm || reducedMotion || event.pointerType !== "mouse") return;
    const bounds = skyRef.current.getBoundingClientRect();
    skyRef.current.style.setProperty("--parallax-x", ((event.clientX - bounds.left) / bounds.width - .5) * -16 + "px");
    skyRef.current.style.setProperty("--parallax-y", ((event.clientY - bounds.top) / bounds.height - .5) * -12 + "px");
  }

  function resetSky() {
    skyRef.current.style.setProperty("--parallax-x", "0px");
    skyRef.current.style.setProperty("--parallax-y", "0px");
  }

  const label = (key) => copy[key] || t(key);

  return <div {...sky.attrs} className="deepstep-galaxy" data-playing={playing} data-arrived={hasFlown} ref={skyRef}
    onPointerMove={moveSky} onPointerLeave={resetSky}>
    <div className="galaxy-nebula" style={{ backgroundImage: "url(" + nebula + ")" }} aria-hidden="true" />
    <div className="galaxy-vignette" aria-hidden="true" />

    <header className="galaxy-top orbitHeader" ref={header}>
      <Link aria-label="DeepStep" className="galaxy-brand" to="/" onClick={settle}>
        <img src="/app-192.png" alt="" width="36" height="36" />
        <span>DeepStep</span>
      </Link>
      <div className="galaxy-top-actions">
        {!playing && <PlanetFinder/>}
        {!playing&&<button ref={more} className="galaxy-control orbitMore" type="button" aria-label={lang==="en"?"More":lang==="tg"?"Бештар":"Ещё"} aria-expanded={expanded} aria-controls="orbit-tools" onClick={()=>expand(!expanded)}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">{[5,12,19].map(x=><circle key={x} cx={x} cy="12" r="2"/>)}</svg>
        </button>}
        <div id="orbit-tools" data-open={expanded} data-flight={playing}>
        {!playing&&(reducedMotion||look.forceMotion)&&<button type="button" className="galaxy-control" aria-pressed={look.forceMotion} onClick={()=>changeLook({forceMotion:!look.forceMotion})}>{look.forceMotion?"По системе":"Все анимации"}</button>}
        {user && !playing && <Link to="/orbit" className="galaxy-control" aria-label="Моя планета" title="Моя планета">🪐</Link>}
        {!playing && <>{sky.control}<Winter className="galaxy-control"/><SpaceRadio className="galaxy-control" /><NotificationBell className="galaxy-control" /></>}
        {playing
          ? <button className="galaxy-control" type="button" key="skip" ref={skipRef} data-skip-flight onClick={settle}>{copy.skip} <LearningIcon name="arrow" bare /></button>
          : !reducedMotion && <button className="galaxy-control" type="button" key="replay" aria-label={copy.replay} title={copy.replay} onClick={() => { expand(false); window.scrollTo({ top: 0, behavior: "instant" }); setPlaying(true); }}>
            <span aria-hidden="true">↻</span> <b className="replay-caption">{copy.replay}</b>
          </button>}
        </div>
        <Link className="galaxy-control galaxy-home" to="/dashboard" aria-label={copy.dashboard} onClick={markGalaxySeen}>
          <svg className="orbitHomeIcon" width="19" height="19" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" fill="none" aria-hidden="true"><path d="M3 10 12 3l9 7v11h-6v-7H9v7H3z"/></svg><span>{copy.dashboard}</span>
        </Link>
      </div>
    </header>

    {playing && <div className="galaxy-flight" aria-label={copy.flight}>
      <div className="galaxy-flight-horizon" aria-hidden="true" />
      <GalaxyFlight />
      <div className="galaxy-flight-emblem" aria-hidden="true">
        <div className="galaxy-flight-orbit" />
        <img src="/app-192.png" alt="" width="108" height="108" />
        <strong>DeepStep</strong>
      </div>
      <div className="galaxy-flight-status">
        <span>{copy.travel}</span>
        <div className="galaxy-flight-meter" aria-hidden="true"><i /></div>
      </div>
    </div>}

    <main className="galaxy-experience" inert={playing}>
      <GalaxyVoyage key={String(calm)} paused={playing} calm={calm}>
        <div className="outer-dust">
          {!calm&&<MeteorField/>}
          <canvas className="distant-stars" aria-hidden="true"/>
          <canvas className="spiral" aria-hidden="true"/>
          <a href="#launch-map">{copy.journeyStart} ↓</a>
        </div>
        <div className="sky-system" role="group" aria-label={copy.map}>
          {systems.map(system => <Link key={system.id} className="sky-world"
            data-system={system.id} aria-label={label(system.title)}
            style={{"--tone":system.color}} to={"/galaxy/"+system.id} onClick={markGalaxySeen}>
            {system.id!=="study" && <span aria-hidden="true"/>}
          </Link>)}
          {user?.is_staff && <Link className="sky-admin" aria-label={copy.admin} to="/admin-statistics"><LearningIcon name="aiQuiz" bare/></Link>}
          <Link className="sky-free" to="/flight">✧ {lang==="en"?"Free flight":lang==="tg"?"Парвози озод":"Свободный полёт"}</Link>
        </div>
      </GalaxyVoyage>
    </main>
  </div>;
}

