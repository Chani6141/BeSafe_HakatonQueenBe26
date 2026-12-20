import "./ReadOnlySwitch.css";

/**
 * The same switch as the rules list draws (see ReadOnlySwitch), but interactive: it is a real
 * button with role="switch", so it works with the mouse, Space and Enter.
 */
export function ToggleSwitch({
  checked,
  onChange,
  label,
  disabled = false,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`ro-switch toggle-switch ro-switch--${checked ? "on" : "off"}`}
    >
      <span className="ro-switch__knob" />
    </button>
  );
}
