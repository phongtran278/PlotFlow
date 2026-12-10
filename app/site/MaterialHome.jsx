import HomeFeedback from "../src/components/HomeFeedback.jsx";
import Button from "../src/components/Button.jsx";
import HeroOrbitDiagram from "../src/components/HeroOrbitDiagram.jsx";
import { homeCopy as copy } from "./homeCopy.js";
import "./material-home.css";

export default function MaterialHome({ projects, onSignIn }) {
  return (
    <div className="pf-material-home" lang="en">
      <header className="pf-m3-header">
        <div className="pf-m3-container pf-m3-header-inner">
          <a className="pf-m3-brand" href="/">PlotFlow</a>
          <nav aria-label={copy.navigation}>
            <Button href="/du-an" variant="quiet">{copy.projects}</Button>
            <Button href="/pricing" variant="quiet">{copy.pricing}</Button>
            <Button onClick={onSignIn} aria-haspopup="dialog">{copy.signIn}</Button>
          </nav>
        </div>
      </header>

      <main>
        <section className="pf-m3-hero" aria-labelledby="pf-m3-title">
          <div className="pf-m3-hero-inner">
            <div className="pf-m3-hero-copy">
              <h1 id="pf-m3-title">{copy.title} <span>{copy.titleAccent}</span></h1>
              <p>{copy.description}</p>
              <div className="pf-m3-actions">
                <Button href="/du-an" variant="primary" size="lg">{copy.explore} <span aria-hidden="true">→</span></Button>
                <Button href="#workflow" variant="secondary" size="lg">{copy.workflowLink}</Button>
              </div>
            </div>
            <div className="pf-m3-hero-visual">
              <HeroOrbitDiagram material translate={message => message} />
            </div>
          </div>
        </section>

        <div className="pf-m3-container">
          {projects.length > 0 && (
            <section className="pf-m3-section" aria-labelledby="pf-m3-projects">
              <div className="pf-m3-section-heading">
                <h2 id="pf-m3-projects">{copy.featured}</h2>
                <Button href="/du-an">{copy.viewAll} <span aria-hidden="true">→</span></Button>
              </div>
              <div className="pf-m3-grid">
                {projects.map(project => (
                  <article className="pf-m3-project" key={project.id}>
                    <h3>{project.name}</h3>
                    <p>{project.developer} · {project.location}</p>
                    <Button href={`/du-an/${project.id}`} variant="quiet" aria-label={`${copy.viewProject}: ${project.name}`}>
                      {copy.viewProject} <span aria-hidden="true">→</span>
                    </Button>
                  </article>
                ))}
              </div>
            </section>
          )}

          <section className="pf-m3-section" id="workflow" aria-labelledby="pf-m3-workflow">
            <h2 id="pf-m3-workflow">{copy.workflow}</h2>
            <ol className="pf-m3-grid pf-m3-workflow">
              {copy.steps.map(({ title, body }) => <li key={title}><h3>{title}</h3><p>{body}</p></li>)}
            </ol>
          </section>

          <section className="pf-m3-section pf-m3-faq" aria-labelledby="pf-m3-faq">
            <h2 id="pf-m3-faq">{copy.questions}</h2>
            {copy.faq.map(([question, answer]) => (
              <details key={question}><summary>{question}</summary><p>{answer}</p></details>
            ))}
          </section>
          <HomeFeedback translate={message => copy.feedback[message] ?? message} />
        </div>
      </main>
      <footer className="pf-m3-container pf-m3-footer"><a className="pf-m3-brand" href="/">PlotFlow</a></footer>
    </div>
  );
}
