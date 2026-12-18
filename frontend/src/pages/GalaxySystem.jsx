import academyCity from "../assets/stitch-city.png";
import PlanetFinder from "./PlanetFinder";
import useSkyStyle from "./useSkyStyle";
import Winter from "../components/Winter";
import SpaceRadio from "../components/SpaceRadio";
import "./celestial.css";
import { useEffect, useRef } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import LearningIcon from "../components/LearningIcon";
import NotificationBell from "../components/NotificationBell";
import { useI18n } from "../context/useI18n";
import { galaxyCopy, markGalaxySeen } from "./galaxyData";
import { getOrbit } from "./orbitCatalog";
import nebula from "../assets/deepstep-nebula.webp";
import "./galaxy.css";
import "./galaxy-orbits.css";

export default function GalaxySystem() {
  const { system: id, "*": sector } = useParams();
  const { lang, t } = useI18n();
  const copy = galaxyCopy(lang);
  const sky = useSkyStyle();
  const orbit = getOrbit(id, sector);
  const headingRef = useRef(null);
  const valid = Boolean(orbit);
  const label = (key) => copy[key] || t(key);

  useEffect(() => {
    if (!valid) return;
    markGalaxySeen();
    window.scrollTo(0, 0);
    headingRef.current?.focus({ preventScroll: true });
  }, [id, sector, valid]);

  if (!orbit) return <Navigate to="/galaxy" replace />;

  const { color, title, system, area, back, original, image:originalImage } = orbit;
  const image = id==="study" && !sector ? academyCity : originalImage;
  const overview = original || (id === "games" ? "/games" : undefined);
  const trail = back === "/galaxy" ? copy.back : label(back === "/galaxy/study" ? system.title : "nav.study-tools");

  return <div {...sky.attrs} className="deepstep-galaxy orbit-shell" style={{ "--orbit-tone": color }}>
    <div className="galaxy-nebula" style={{ backgroundImage: "url(" + nebula + ")" }} aria-hidden="true" />
    <div className="galaxy-vignette" aria-hidden="true" />
    <header className="galaxy-top">
      <Link className="galaxy-brand" to="/"><img src="/app-192.png" alt="" width="36" height="36" /><span>DeepStep</span></Link>
      <div className="galaxy-top-actions">
        <>{sky.control}<Winter className="galaxy-control"/><SpaceRadio className="galaxy-control" /><NotificationBell className="galaxy-control" /></>
        <Link className="galaxy-control orbit-back" to={back}><span aria-hidden="true">←</span> {trail}</Link>
        {back !== "/galaxy" && <Link className="galaxy-control orbit-map-link" to="/galaxy" aria-label={copy.back}><LearningIcon name="astronomy" bare /></Link>}
      </div>
    </header>
    <main className="orbit-content ds-sector">
      <header className="orbit-intro" data-image={Boolean(image)}>
        {image && <img className="orbit-intro-image" src={image} alt="" width="1536" height="1024" />}
        <div className="orbit-intro-copy">
          <div className="orbit-emblem" aria-hidden="true"><LearningIcon name={system.icon} bare /></div>
          <h1 ref={headingRef} tabIndex={-1}>{label(title)}</h1>
          <p>{sector ? copy.pick : copy[system.id + "Hint"]}</p>
          {overview && <Link className="orbit-overview" to={overview}>{copy.overview} <LearningIcon name="arrow" bare /></Link>}
        </div>
        <div className="orbit-intro-art" aria-hidden="true"><i /><i /><i /><b /></div>
      </header>
      <PlanetFinder key={id+sector} inline/>
      <nav className="orbit-destinations" data-illustrated={area.some((item) => item[3])} aria-label={label(title)}>
        <ul>
          {area.map(([url, key, icon, art, hint, tone], index) => (
            <li key={url} style={{ "--arrival": Math.min(index, 7), "--destination-tone": tone || color }}>
            <Link to={url} className="orbit-destination" data-picture={Boolean(art)}>
              {art && <img className="orbit-destination-art" src={art} alt="" width="1536" height="1024" />}
              <span className="orbit-destination-icon"><LearningIcon name={icon} bare /></span>
              <span className="orbit-destination-copy">
                <strong>{label(key)}</strong>
                {hint && <small>{label(hint)}</small>}
              </span>
              <span className="orbit-destination-arrow"><LearningIcon name="arrow" bare /></span>
            </Link>
            </li>
          ))}
        </ul>
      </nav>
    </main>
  </div>;
}


