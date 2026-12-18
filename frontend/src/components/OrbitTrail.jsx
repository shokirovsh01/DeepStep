import { Link } from "react-router-dom";
import { useI18n } from "../context/useI18n";
import { galaxyCopy } from "../pages/galaxyData";
import { findOrbitForPath } from "../pages/orbitCatalog";
import LearningIcon from "./LearningIcon";

export default function OrbitTrail({ pathname }) {
  const { lang, t } = useI18n();
  const copy = galaxyCopy(lang);
  const orbit = findOrbitForPath(pathname);

  if (pathname.replace(/\/+$/, "") === "/dashboard") return null;

  return <nav className="orbit-trail" aria-label={t("shell.location")}>
    <Link to="/galaxy">
      <LearningIcon name="astronomy" bare /> {copy.back}
    </Link>
    {orbit && <>
      <span aria-hidden="true" className="orbit-trail-line" />
      <Link to={orbit.path}>{copy[orbit.title] || t(orbit.title)}</Link>
    </>}
  </nav>;
}
