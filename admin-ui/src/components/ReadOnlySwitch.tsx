import "./ReadOnlySwitch.css";

/**
 * The rule's on/off switch exactly as drawn in the design, but disabled: it shows the state and
 * is announced as a switch (role + aria-checked), yet cannot be changed. Editing a rule belongs
 * to the follow-up task, which will make this interactive.
 */
export function ReadOnlySwitch({ checked, label }: { checked: boolean; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled
      className={`ro-switch ro-switch--${checked ? "on" : "off"}`}
    >
      <span className="ro-switch__knob" />
    </button>
  );
}
