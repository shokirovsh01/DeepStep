import { Link } from "react-router-dom";
import { useI18n } from "../context/useI18n";
import LearningIcon from "./LearningIcon";
import { galaxyCopy } from "../pages/galaxyData";

export default function GalaxyLaunch() {
  const { lang } = useI18n();
  return <Link className="home-hero-secondary home-hero-galaxy" to="/galaxy">
    <LearningIcon name="astronomy" bare /> {galaxyCopy(lang).open}
  </Link>;
}
