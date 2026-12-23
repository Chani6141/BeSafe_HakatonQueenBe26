import { useEffect, useRef, useState } from "react";
import { useLanguage } from "../../i18n/LanguageProvider";

type Result = { server: string; state: "off" | "connected" | "failed"; version: number | null };
const labels = {
  he: {
    title: "התוסף בדפדפן הזה", checking: "בודק חיבור…", missing: "אין מענה מהתוסף. יש לבדוק שהוא מותקן ולרענן את הדף.",
    connected: "מחובר", failed: "בדיקת החיבור נכשלה", off: "ההגנה כבויה", retry: "בדיקה חוזרת",
    local: "מקומי", version: "גרסת הכללים", mismatch: "התוסף והדשבורד משתמשים בשרתים שונים",
  },
  en: {
    title: "Extension in this browser", checking: "Checking…", missing: "No extension response. Check installation and reload the page.",
    connected: "Connected", failed: "Connection check failed", off: "Protection is off", retry: "Check again",
    local: "Local", version: "Rules version", mismatch: "The extension and dashboard use different servers",
  },
};

export function ExtensionConnection() {
  const { language } = useLanguage();
  const t = labels[language];
  const panel = useRef<HTMLDivElement>(null);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result | "checking" | "missing">("checking");

  useEffect(() => {
    const node = panel.current!;
    let timeout: number;
    let pending = false;
    function receive(event: Event) {
      if (!pending || !(event instanceof CustomEvent)) return;
      let data;
      try { data = JSON.parse(event.detail); } catch { return; }
      if (!data || typeof data.server !== "string" || !["connected", "failed", "off"].includes(data.state)
          || !(data.version === null || Number.isInteger(data.version))) return;
      pending = false;
      window.clearTimeout(timeout);
      setResult(data);
    }
    function check() {
      if (pending || document.hidden) return;
      pending = true;
      setResult("checking");
      timeout = window.setTimeout(() => { pending = false; setResult("missing"); }, 12000);
      node.dispatchEvent(new Event("warnly:check", { bubbles: true }));
    }
    node.addEventListener("warnly:connection", receive);
    document.addEventListener("visibilitychange", check);
    const timer = window.setInterval(check, 60000);
    check();
    return () => {
      window.clearInterval(timer);
      window.clearTimeout(timeout);
      node.removeEventListener("warnly:connection", receive);
      document.removeEventListener("visibilitychange", check);
    };
  }, [attempt]);

  return (
    <div className="dash__connection" id="warnly-connection" ref={panel}>
      <strong>{t.title}</strong>
      <div aria-live="polite">
        {typeof result === "string" ? t[result] : <>
          <div>{result.server === "http://127.0.0.1:5188" ? t.local : result.server === "https://warnly.onrender.com" ? "Render" : <bdi>{result.server}</bdi>} · {t[result.state]}</div>
          {result.state === "connected" && result.version !== null && <div>{t.version} {result.version}</div>}
          {result.server !== location.origin && <strong className="dash__mismatch">{t.mismatch}</strong>}
        </>}
      </div>
      <button type="button" disabled={result === "checking"} onClick={() => setAttempt(n => n + 1)}>{t.retry}</button>
    </div>
  );
}
