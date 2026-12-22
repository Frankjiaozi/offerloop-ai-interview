import { Eye, EyeOff } from "lucide-react";

interface PasswordInputProps {
  value: string;
  onChange: (value: string) => void;
  visible: boolean;
  onToggleVisibility: () => void;
  showLabel: string;
  hideLabel: string;
  ariaLabel: string;
  placeholder?: string;
  disabled?: boolean;
  autoComplete?: string;
}

export function PasswordInput({
  value,
  onChange,
  visible,
  onToggleVisibility,
  showLabel,
  hideLabel,
  ariaLabel,
  placeholder,
  disabled,
  autoComplete,
}: PasswordInputProps) {
  return (
    <div className="relative">
      <input
        className="text-input pr-12"
        type={visible ? "text" : "password"}
        aria-label={ariaLabel}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
      />
      <button
        type="button"
        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted"
        onClick={onToggleVisibility}
        aria-label={visible ? hideLabel : showLabel}
      >
        {visible ? <EyeOff size={16} /> : <Eye size={16} />}
      </button>
    </div>
  );
}
