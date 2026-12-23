import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Navigate, useLocation } from "react-router";
import { useAuth } from "../auth/AuthProvider";
import { SessionGate, isSessionUndecided } from "../auth/SessionGate";
import { AlertCircleIcon, ChevronIcon, EyeIcon, EyeOffIcon, InfoIcon, LockIcon, ReportsIcon, RulesIcon, StatsIcon } from "../components/icons";
import { LanguageSwitcher } from "../components/LanguageSwitcher";
import { ShieldPattern } from "../components/ShieldPattern";
import { Wordmark } from "../components/Wordmark";
import { useLanguage } from "../i18n/LanguageProvider";
import "./LoginPage.css";

export function LoginPage() {
  const { status, error, login, clearError } = useAuth();
  const { t, dir } = useLanguage();
  const location = useLocation();
  const copy = t.login;
  const [password, setPassword] = useState("");
  const [revealed, setRevealed] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const errorId = useId();
  const submitting = status === "signingIn";

  // After a failed attempt the button was disabled, so focus fell to <body>: put it back in the field.
  useEffect(() => {
    if (error && !submitting) inputRef.current?.focus();
  }, [error, submitting]);

  // Not decided yet: no sign-in form (it would flash and then vanish for someone who is already signed in).
  if (isSessionUndecided(status)) return <SessionGate />;

  if (status === "signedIn") {
    const from = (location.state as { from?: string } | null)?.from;
    return <Navigate to={from ?? "/rules"} replace />;
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    void login(password);
  }

  return (
    <div className="login" dir={dir}>
      <ShieldPattern id="login-shield" opacity={0.13} />
      <main className="login__main">
        <section className="login__brand">
          <div className="login__logo">
            <Wordmark name={t.brand.name} />
          </div>
          <div className="login__pitch">
            <p className="login__headline" role="presentation">
              <span>{copy.headline[0]}</span>
              <span className="login__headline-2">{copy.headline[1]}</span>
              <span className="login__headline-3">{copy.headline[2]}</span>
            </p>
            <p className="login__intro">{copy.intro}</p>
          </div>
          <ul className="login__features">
            <li><RulesIcon />{copy.navRules}</li>
            <li><ReportsIcon />{copy.navReports}</li>
            <li><StatsIcon />{copy.navStats}</li>
          </ul>
        </section>

        <form className="login__card" onSubmit={onSubmit} noValidate>
          <div className="login__card-head">
            <div className="login__lock"><LockIcon /></div>
            <h1 className="login__title">{copy.title}</h1>
            <p className="login__subtitle">{copy.subtitle}</p>
          </div>

          <div className="login__field">
            <label htmlFor="admin-password" className="login__label">{copy.passwordLabel}</label>
            <div className="login__input-wrap">
              <input
                ref={inputRef}
                id="admin-password"
                className={`login__input${error ? " login__input--error" : ""}`}
                type={revealed ? "text" : "password"}
                autoComplete="current-password"
                value={password}
                disabled={submitting}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? errorId : undefined}
                onChange={(event) => {
                  setPassword(event.target.value);
                  if (error) clearError();
                }}
              />
              <button
                type="button"
                className="login__reveal"
                aria-label={revealed ? copy.hidePassword : copy.showPassword}
                aria-pressed={revealed}
                onClick={() => setRevealed((value) => !value)}
              >
                {revealed ? <EyeOffIcon /> : <EyeIcon />}
              </button>
            </div>
            {error && (
              <div id={errorId} className="login__error" role="alert">
                <AlertCircleIcon />
                {error === "wrong" ? copy.errorWrong : error === "empty" ? copy.errorEmpty : copy.errorFailed}
              </div>
            )}
          </div>

          <button type="submit" className="login__submit" disabled={submitting} aria-busy={submitting}>
            {submitting ? copy.submitting : copy.submit}
            <ChevronIcon direction={dir === "rtl" ? "left" : "right"} />
          </button>

          <p className="login__hint"><InfoIcon />{copy.hint}</p>
        </form>
      </main>

      <footer className="login__footer">
        <span>{t.brand.footer}</span>
        <LanguageSwitcher />
      </footer>
    </div>
  );
}

