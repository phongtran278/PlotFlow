import HomeFeedback from "../src/components/HomeFeedback.jsx";
import Button from "../src/components/Button.jsx";
import HeroOrbitDiagram from "../src/components/HeroOrbitDiagram.jsx";
import overview from "../homepage/overview-demo.webp";
import { homeCopy as copy } from "./homeCopy.js";
import "./material-home.css";

export default function MaterialHome({ projects, onSignIn }) {
  return (
    <div className="pf-material-home" lang="en">
      <header className="pf-m3-header" id="top">
        <div className="pf-m3-container pf-m3-header-inner">
          <a className="pf-m3-brand" href="/">PlotFlow</a>
          <nav aria-label={copy.navigation}>
            <a href="/du-an">{copy.projects}</a>
            <a href="#workflow">{copy.workflow}</a>
            <a href="/pricing">{copy.pricing}</a>
          </nav>
          <Button onClick={onSignIn} aria-haspopup="dialog">{copy.signIn}</Button>
        </div>
      </header>

      <main>
        <section className="pf-m3-hero" aria-labelledby="pf-m3-title">
          <div className="pf-m3-hero-copy pf-m3-container">
            <h1 id="pf-m3-title">{copy.title}</h1>
            <p>{copy.description}</p>
            <div className="pf-m3-actions">
              <Button href="/du-an" variant="primary" size="lg">{copy.explore} <span aria-hidden="true">↗</span></Button>
              <Button href="#workflow" size="lg">{copy.workflowLink}</Button>
            </div>
          </div>
          <div className="pf-m3-hero-visual">
            <HeroOrbitDiagram material translate={message => message} />
          </div>
        </section>

        <section className="pf-m3-intro pf-m3-container" aria-label={copy.introLabel}>
          <p>{copy.intro} <span>{copy.introDetail}</span></p>
        </section>

        <section className="pf-m3-output pf-m3-container" aria-labelledby="pf-m3-output-title">
          <div className="pf-m3-section-heading">
            <h2 id="pf-m3-output-title">{copy.output}</h2>
            <p>{copy.outputDetail}</p>
          </div>
          <figure>
            <img src={overview} width="1320" height="934" loading="lazy" alt={copy.outputAlt} />
            <figcaption><span>{copy.outputProject}</span><span>{copy.outputType}</span></figcaption>
          </figure>
        </section>

        <div className="pf-m3-container">
          <section className="pf-m3-section pf-m3-workflow" id="workflow" aria-labelledby="pf-m3-workflow">
            <h2 id="pf-m3-workflow">{copy.workflow}</h2>
            <ol className="pf-m3-rows">
              {copy.steps.map(({ title, body }) => <li key={title}><h3>{title}</h3><p>{body}</p></li>)}
            </ol>
          </section>

          {projects.length > 0 && (
            <section className="pf-m3-section" id="featured-projects" aria-labelledby="pf-m3-projects">
              <div className="pf-m3-section-heading">
                <h2 id="pf-m3-projects">{copy.featured}</h2>
                <Button href="/du-an">{copy.viewAll} <span aria-hidden="true">↗</span></Button>
              </div>
              <div className="pf-m3-projects">
                {projects.map(project => (
                  <a className="pf-m3-project" href={`/du-an/${project.id}`} key={project.id}>
                    <h3>{project.name}</h3>
                    <p>{project.developer} · {project.location}</p>
                    <span aria-hidden="true">↗</span>
                  </a>
                ))}
              </div>
            </section>
          )}

          <section className="pf-m3-section pf-m3-faq" id="faq" aria-labelledby="pf-m3-faq">
            <h2 id="pf-m3-faq">{copy.questions}</h2>
            {copy.faq.map(([question, answer]) => (
              <details key={question}><summary>{question}</summary><p>{answer}</p></details>
            ))}
          </section>
          <div id="feedback"><HomeFeedback translate={message => copy.feedback[message] ?? message} /></div>
        </div>
      </main>

      <footer className="pf-m3-footer">
        <div className="pf-m3-container pf-m3-footer-inner">
          <div>
            <a className="pf-m3-brand" href="/">PlotFlow</a>
            <p>{copy.footerDescription}</p>
          </div>
          <nav aria-label={copy.footerNavigation}>
            <a href="/du-an">{copy.projects}</a>
            <a href="/pricing">{copy.pricing}</a>
            <a href="#workflow">{copy.workflow}</a>
            <a href="#faq">{copy.questions}</a>
            <a href="#feedback">{copy.footerFeedback}</a>
          </nav>
          <Button href="#top" variant="quiet">{copy.backToTop} <span aria-hidden="true">↑</span></Button>
        </div>
      </footer>
    </div>
  );
}
