import {reducedMotionQuery} from "../motion";
import {createTraffic} from "./planetTraffic";
import { paintHorizon, moveHorizon } from "./horizon";
import { drawSettlement } from "./settlement";
import { makeSurface, lightSurface } from "./planetSurface";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import LearningIcon from "../components/LearningIcon";
import { useI18n } from "../context/useI18n";
import wallpaper from "../assets/deepstep-nebula.webp";
import { galaxyCopy } from "./galaxyData";
import { getOrbit } from "./orbitCatalog";
import "./galaxy-voyage.css";

const route = ["study", "languages", "work", "assistant", "games", "community"];
const stops = route.map((id) => getOrbit(id));
const clamp = (n) => Math.max(0, Math.min(1, n));
const ease = (n) => n * n * (3 - 2 * n);
import "./cinema.css";

function follow(track, adaptive, lower) {
  const stage = track.querySelector(".transit");
  const [space, globe, mist, shade] = stage.querySelectorAll(":scope > i");
  const worlds = stage.querySelectorAll(".landing");
  const canvas = stage.querySelector(".terrain");
  let surface, width, height;
  const lite = adaptive || navigator.hardwareConcurrency <= 4 || navigator.deviceMemory <= 4 || navigator.connection?.saveData || /2g/.test(navigator.connection?.effectiveType);
  stage.classList.toggle("light-flight", Boolean(lite));
  const preferences = track.closest(".deepstep-galaxy").dataset;
  const horizon = stage.querySelector(".gravity-gate");
  let painted = false;
  function primeGate() {
    if (painted || reduced.matches || preferences.warp==="off") return;
    paintHorizon(horizon.firstElementChild,lite);
    painted = true;
  }
  const system = stage.querySelector(".sky-system");
  const dust = stage.querySelector(".outer-dust");
  const targets = system.querySelectorAll(".sky-world");
  const points = {study:[22,68],languages:[51,85],assistant:[88,63],work:[12,30],games:[47,14],community:[82,24]};
  const traffic=createTraffic(stage.querySelector(".planet-traffic"),lite);
  const buildings = stage.querySelector(".buildings");
  const nav = stage.querySelector("nav");
  let approachLength;
  const beacons = [...stage.querySelectorAll(".building-links")];
  const menus = [...stage.querySelectorAll("article")];
  const dots = stage.querySelectorAll("nav a");
  const reduced = reducedMotionQuery();
  function prepare() {
    if (surface !== undefined || reduced.matches) return;
    surface = (!lite && makeSurface(canvas)) || lightSurface(canvas);
    if (surface && width && height) surface.paint(0,.4,width,height);
  }
  let skyReady=false;
  const idle = window.requestIdleCallback?.(prepare);
  const gateIdle = window.requestIdleCallback?.(primeGate);
  let frame, previous = -1, length, start;
  let probe=0, lastDraw=0, previousTime=0, samples=0, slow=0;
  function sampleFrame(time) {
    probe=0;
    if(document.hidden || reduced.matches || time-lastDraw>200){
      samples=slow=previousTime=0;
      return;
    }
    if(previousTime){
      samples++;
      if(time-previousTime>34)slow++;
      if(samples===30){
        if(slow>=18){lower(true);return}
        samples=slow=0;
      }
    }
    previousTime=time;
    probe=requestAnimationFrame(sampleFrame);
  }
  function draw(timestamp) {
    if(!lite && !reduced.matches && timestamp){
      lastDraw=timestamp;
      if(!probe)probe=requestAnimationFrame(sampleFrame);
    }
    frame = 0;
    if (reduced.matches || !length) return;
    const travel = clamp(1+(scrollY-start)/approachLength);
    const zoom = ease(clamp(travel/.56));
    const reveal = ease(clamp((travel-.35)/.21));
    const approach = ease(clamp((travel-.65)/.35));
    dust.style.opacity = 1-reveal;
    dust.style.visibility = reveal===1 ? "hidden" : "visible";
    dust.querySelector(".spiral").style.transform = "scale("+(.27*Math.pow(25,zoom))+") rotate("+(-21+zoom*37)+"deg)";
    dust.querySelector("a").style.opacity = 1-clamp(zoom*2);
    system.style.visibility = reveal && travel<1 ? "visible" : "hidden";
    system.style.opacity = reveal*(1-ease(clamp((approach-.24)/.64)));
    nav.style.visibility = travel<1 ? "hidden" : "visible";
    const size = width<=760 ? width*.9 : Math.min(width,height)*.8;
    const targetX = width*.22+(width*.28+size*.07)*approach;
    const targetY = height*(.68-.18*approach);
    if(travel<1){
      for(const el of targets){
        const [x,y]=points[el.dataset.system];
        const spread = .72+.28*reveal+approach*1.85;
        const px=targetX+(x-22)*width*spread/100;
        const py=targetY+(y-68)*height*spread/100;
        el.style.transform="translate3d("+px+"px,"+py+"px,0) translate(-50%,-50%)";
      }
    }
    const position = clamp((scrollY - start) / length) * (stops.length - .35);
    if (position > .25) primeGate();
    const tone = preferences.light==="ice"?"#78edff":preferences.light==="gold"?"#ffce77":null;
    if(preferences.warp==="off") horizon.hidden=true;
    else moveHorizon(horizon,position,stops,width,height,lite,preferences.warp,tone);
    const index = Math.floor(position);
    const p = position - index;
    const fade = (a,b) => ease(clamp((p-a)/(b-a)));
    if (previous !== index) {
      stage.style.setProperty("--sun", stops[index].color);
      beacons.forEach(group => group.hidden=true);
      menus.forEach((menu,i) => {
        worlds[i].hidden = menu.hidden = i !== index;
        dots[i].setAttribute("aria-current", String(i === index));
      });
      previous = index;
    }
    const enter = fade(0,.46);
    const leave = fade(.76,1);
    const visible = fade(.46,.57) * (1-fade(.76,.86));
    const depth = enter - leave;
    space.style.transform = "scale(" + (1+.12*depth) + ")";
    const sphere = (index ? fade(0,.13) : 1)*(1-fade(.34,.455)) + fade(.82,.91)*(1-fade(.91,1));
    globe.style.opacity = sphere;
    if (travel<1) {
      const distance = .122+.238*approach;
      globe.style.opacity = reveal;
      globe.style.transform = "translate3d("+(targetX-width/2)+"px,"+(targetY-height/2)+"px,0) scale("+distance+")";
    } else if (sphere) {
      const approach = p < .8 ? enter : 1-fade(.80,1);
      globe.style.transform = "translate3d(" + (7-15*approach) + "%," + (9*approach) + "%,0) scale(" + (.36*Math.pow(10,approach)) + ") rotate(" + (approach*14+index*57) + "deg)";
    }
    const opacity = fade(.3,.395)*(1-fade(.815,.9));
    if (opacity && surface === undefined) prepare();
    const flight = opacity && surface?.paint(index,p,width,height);
    canvas.style.opacity = flight ? opacity : 0;
    const veil = flight ? .24*(fade(.26,.34)-fade(.34,.41)+fade(.81,.86)-fade(.86,.93)) : fade(.26,.402)-fade(.402,.55)+fade(.76,.85)-fade(.85,.93);
    mist.style.opacity = veil;
    shade.style.opacity = fade(.39,.51)*(1-fade(.78,.88));
    if (veil) mist.style.transform = "scale(" + (1+.85*(fade(.26,.55)-fade(.76,.93))) + ")";
    const ground = worlds[index];
    if (!flight && opacity && !ground.hasAttribute("src")) ground.src = ground.dataset.src;
    ground.style.opacity = flight ? 0 : fade(.36,.45)*(1-fade(.805,.89));
    ground.style.transform = "scale(" + (1+.20*(fade(.36,.71)-fade(.75,.9))) + ")";
    const settlementOpacity=flight ? fade(.46,.54)*(1-fade(.76,.825)) : 0;
    buildings.style.opacity=settlementOpacity;
    traffic.update(index,p,width,height,surface?.simple,settlementOpacity);
    const facades = settlementOpacity ? drawSettlement(buildings,index,p,width,height,surface.simple) : [];
    const group = beacons[index];
    const shown = new Map();
    if (settlementOpacity > .65 && group.children.length) {
      // Nearest facades win. Keep touch targets clear of the menu and navigation.
      const mobile = width <= 760;
      for (const point of facades) {
        const {x,y,slot} = point;
        if (x < (mobile ? 26 : Math.min(540,width*.47)+width*.08+30) ||
            x > (mobile ? width-26 : width*.97-74) ||
            y < (mobile ? 72 : 28) || y > (mobile ? height*.37 : height-28)) continue;
        const id = slot % group.children.length;
        if (shown.has(id) || [...shown.values()].some(a => Math.hypot(a.x-x,a.y-y)<68)) continue;
        shown.set(id,point);
      }
    }
    group.hidden = !shown.size;
    if (shown.size) Array.from(group.children).forEach((link,id)=>{
      const point = shown.get(id);
      link.hidden = !point;
      if (point) link.style.setProperty("--tip-shift",Math.max(0,104-point.x)-Math.max(0,point.x+104-width)+"px");
      if (point) link.style.transform = "translate3d("+Math.round(point.x-24)+"px,"+Math.round(point.y-24)+"px,0)";
    });
    const menu = menus[index];
    menu.style.visibility = visible > .04 ? "visible" : "hidden";
    menu.style.opacity = visible;
    menu.style.transform = "translateY(" + (45*(1-visible)) + "px)";
  }
  function queue() { if (!frame) frame = requestAnimationFrame(draw); }
  function measure() {
    if(!reduced.matches && !skyReady){spiral(dust.querySelector(".spiral"));skyReady=true}
    approachLength = track.querySelector("#launch-map").offsetTop*260/150;
    width = stage.clientWidth;
    height = stage.clientHeight;
    length = track.offsetHeight - stage.offsetHeight - approachLength;
    start = track.getBoundingClientRect().top + scrollY + approachLength;
    if (reduced.matches) {
      beacons.forEach(group => group.hidden=true);
      traffic.update(0,0,0,0,false,0);
      horizon.hidden=true;

      menus.forEach(menu => { menu.hidden = false; menu.removeAttribute("style"); });
      previous = -1;
    }
    queue();
  }
  const settings = new MutationObserver(queue);
  settings.observe(track.closest(".deepstep-galaxy"),{attributes:true,attributeFilter:["data-light","data-warp"]});
  const observer = new ResizeObserver(measure);
  observer.observe(track);
  observer.observe(track.parentElement);
  observer.observe(stage);
  reduced.addEventListener("change", measure);
  window.addEventListener("scroll", queue, { passive:true });
  measure();
  return () => {
    window.cancelIdleCallback?.(idle);
    window.cancelIdleCallback?.(gateIdle);
    traffic.destroy();
    surface?.dispose();
    observer.disconnect();
    settings.disconnect();


    reduced.removeEventListener("change", measure);
    window.removeEventListener("scroll", queue);
    cancelAnimationFrame(frame);
    cancelAnimationFrame(probe);
  };
}

export default function GalaxyVoyage({ paused, children, calm }) {
  const track = useRef(null);
  const [adaptive,lower]=useState(false);
  const { lang, t } = useI18n();
  const copy = galaxyCopy(lang);
  const text = key => copy[key] || t(key);
  useEffect(() => { if (!paused) return follow(track.current,adaptive||calm,lower); }, [paused,lang,adaptive,calm]);
  return <section ref={track} id="galaxy-journey" aria-label={copy.journeyTitle}
    style={{"--sky":"url("+wallpaper+")","--distance":stops.length-.35}}>
    {stops.map(({system},i) => <span key={system.id} id={"journey-"+system.id} style={{top:"calc(260svh + "+ (i+.62)+" * 170svh)",gridRow:i+1}}/>)} 
    <span id="launch-map" style={{top:"150svh"}}/>
    <div className="transit">
      {children}
      <i className="deep-sky"/><i className="terra"/><i className="air"/>{stops.map(({system}) => <img key={system.id} hidden className="landing" decoding="async" alt="" data-src={new URL(`./world-${system.id}.svg`, import.meta.url).href} />)}
      <canvas key={String(adaptive)} className="terrain" aria-hidden="true"/><canvas className="planet-traffic" aria-hidden="true"/><canvas className="buildings" aria-hidden="true"/><i className="shade"/>
      <div className="gravity-gate" hidden aria-hidden="true"><canvas/><canvas className="warp-tunnel"/></div>
      <nav aria-label={copy.journeyTitle}>
        {stops.map(({system,title,color}) => <a key={system.id} href={"#journey-"+system.id}
          aria-label={text(title)} title={text(title)} style={{"--tone":color}} />)}
      </nav>
      {stops.map(({system,title,color,area},i) => <div className="destination" key={system.id}
        style={{"--tone":color,gridRow:i+1}}>
        
        <div className="building-links" hidden>
          {area.slice(0,4).map(([url,key,icon]) => <Link hidden key={url} to={url}
            aria-label={text(key)} onKeyDown={e=>{if(e.key==="Escape")e.currentTarget.dataset.dismissed="true"}}
            onPointerEnter={e=>delete e.currentTarget.dataset.dismissed}
            onFocus={e=>delete e.currentTarget.dataset.dismissed}>
            <span aria-hidden="true">{text(key)}</span>
            <LearningIcon name={icon} bare/>
          </Link>)}
        </div>
        <article>
          <small>0{i+1}　/　0{stops.length}</small>
          <h2>{text(title)}</h2>
          <p>{copy[system.id+"Hint"]}</p>
          {area.slice(0,4).map(([url,key,icon]) => <Link key={url} to={url}>
            <LearningIcon name={icon} bare/>{text(key)}<LearningIcon name="arrow" bare/>
          </Link>)}
          <Link to={"/galaxy/"+system.id}>{copy.journeyTools}<LearningIcon name="arrow" bare/></Link>
        </article>
      </div>)}
    </div>
  </section>;
}

function spiral(canvas) {
  const ctx=canvas.getContext("2d");
  const size=canvas.width=canvas.height=820;
  let state=784;
  const random=()=> (state=Math.imul(state,1664525)+1013904223>>>0)/4294967296;
  const stars=canvas.previousElementSibling;
  stars.width=1100;stars.height=900;
  const sky=stars.getContext("2d");
  if(!ctx || !sky){
    canvas.style.background="radial-gradient(ellipse at center,#fff 0%,#cab4ff 3%,#6647c877 12%,transparent 40%)";
    return;
  }
  for(let i=0;i<530;i++){
    sky.globalAlpha=.18+random()*.78;
    sky.fillStyle=i%3===0?"#ffe4bb":"#cee2ff";
    const r=random()**4*1.9+.44;
    sky.fillRect(random()*1100,random()*900,r,r);
  }
  ctx.translate(size/2,size/2);
  ctx.globalCompositeOperation="lighter";
  function glow(radius,color){
    const gradient=ctx.createRadialGradient(0,0,0,0,0,radius);
    gradient.addColorStop(0,color);
    gradient.addColorStop(1,"transparent");
    ctx.fillStyle=gradient;
    ctx.fillRect(-radius,-radius,radius*2,radius*2);
  }
  ctx.scale(1,.53);
  glow(386,"#6451bc97");
  glow(144,"#ff9672b0");
  for(let i=0;i<33000;i++){
    const r=random()*365;
    const angle=4.6*Math.log(1+r/95)+Math.floor(random()*3)*Math.PI*2/3+(random()+random()-1)*.69;
    const blur=(random()+random()-1)*34;
    const point=random()<.04?2.5:1.25;
    ctx.globalAlpha=(1-r/405)*(.19+random()*.68);
    ctx.fillStyle=i%7===0?"#ffaf96":i%3===0?"#a18aff":"#9ddaff";
    ctx.fillRect(Math.cos(angle)*r+blur,Math.sin(angle)*r+random()*28-14,point,point*1.6);
  }
  ctx.globalAlpha=1;
  glow(74,"#ffe6b9");
  glow(37,"#fff");
}


