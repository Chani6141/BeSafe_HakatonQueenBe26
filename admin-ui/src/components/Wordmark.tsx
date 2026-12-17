import { ShieldCheckIcon } from "./icons";
import "./Wordmark.css";

/** The "Warnly." logo: shield + name + pink dot. Always LTR, as in the designs. */
export function Wordmark({ name, size = "large" }: { name: string; size?: "large" | "small" }) {
  return (
    <div className={`wordmark wordmark--${size}`} dir="ltr">
      <ShieldCheckIcon size={size === "large" ? 38 : 26} />
      <span>
        {name}
        <span className="wordmark__dot">.</span>
      </span>
    </div>
  );
}
