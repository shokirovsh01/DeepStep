export default function PageIntro({ title, description, tone = "green", mark, children }) {
  return (
    <header className={"section-intro tone-" + tone}>
      <div className="section-intro-copy">
        <h1>{title}</h1>
        {description && <p>{description}</p>}
        {children}
      </div>
      {mark && <span className="section-intro-mark" aria-hidden="true">{mark}</span>}
    </header>
  );
}
