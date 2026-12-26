import type { ReactNode } from "react";
import lightLogo from "./logo-education.svg";
import darkLogo from "./logo-education-dark.svg";
import artwork from "./projects.svg";
import "./IdWelcome.css";

interface WelcomeProps {
  onClick?: () => void;
  href?: string;
  busy?: boolean;
  error?: string;
  children?: ReactNode;
}

export function IdWelcome({ onClick, href, busy, error, children }: WelcomeProps) {
  const label = <>
    <svg aria-hidden="true" viewBox="0 0 24 24">
      <circle cx="9" cy="6.8" r="4.3" />
      <path d="M1 19c0-4 3.8-6.4 8-6.4 1.8 0 3 .3 4.4.9a5.6 5.6 0 0 0 2.8 5.1V21H3a2 2 0 0 1-2-2Z" />
      <path fillRule="evenodd" d="M20 17.1a4.2 4.2 0 1 0-3-.2v4.3l1.7 1.7 2-2-.9-.9 1.2-1.2-1-1ZM17 13a1.5 1.5 0 1 0 3 0 1.5 1.5 0 1 0-3 0" />
    </svg>
    {busy ? "Открываем вход…" : "Войти через INNOPROG ID"}
  </>;
  return (
    <main className="id-welcome" aria-labelledby="iw-heading">
      <div className="iw-layout">
        <div className="iw-brand">
          <img className="iw-light" src={lightLogo} alt="INNOPROG Education" />
          <img className="iw-dark" src={darkLogo} alt="INNOPROG Education" />
        </div>
        <div className="iw-art" aria-hidden="true">
          <img src={artwork} alt="" width="360" height="360" />
        </div>
        <h1 className="iw-heading" id="iw-heading" data-long="">INNOPROG PROJECTS</h1>
        <p className="iw-description">{"Учебные проекты, этапы работы\nи обратная связь"}</p>
        <div className="iw-actions">
          {error && <p className="iw-alert" role="alert">{error}</p>}
          {children}
          {href ? <a className="iw-action" href={href} onClick={onClick}>{label}</a> : (
            <button className="iw-action" type="button" disabled={busy} aria-busy={busy} onClick={onClick}>
              {label}
            </button>
          )}
        </div>
      </div>
    </main>
  );
}
