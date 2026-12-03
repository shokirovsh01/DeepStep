import { useEffect, useId, useRef, useState } from "react";

export default function Dropdown({ label, value, options, onChange, align = "start", className = "", icon, showMenuTitle = false }) {
  const id = useId();
  const root = useRef(null);
  const trigger = useRef(null);
  const typed = useRef({ text: "", time: 0 });
  const [open, setOpen] = useState(false);
  const [above, setAbove] = useState(false);
  const [active, setActive] = useState(-1);
  const selected = options.findIndex((option) => option.value === value);
  const highlighted = options[active] ? active : Math.max(selected, 0);
  const itemId = (index) => id + "-option-" + index;

  useEffect(() => {
    if (!open) return;
    function outside(event) {
      if (!root.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  useEffect(() => {
    if (open) document.getElementById(id + "-option-" + highlighted)?.scrollIntoView({ block: "nearest" });
  }, [open, id, highlighted]);

  function display(index = Math.max(selected, 0)) {
    if (!options.length) return;
    const rect = trigger.current.getBoundingClientRect();
    setAbove(window.innerHeight - rect.bottom < 245 && rect.top > window.innerHeight - rect.bottom);
    setActive(index);
    setOpen(true);
  }

  function choose(index) {
    const option = options[index];
    setOpen(false);
    if (option && option.value !== value) onChange(option.value);
  }

  function handleKeys(event) {
    if (event.key === "Escape" && open) {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      return;
    }
    if (event.key === "Tab" && open) {
      choose(highlighted);
      return;
    }
    if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
      event.preventDefault();
      const direction = event.key === "ArrowDown" ? 1 : -1;
      const index = event.key === "Home" ? 0 : event.key === "End" ? options.length - 1
        : open ? Math.min(options.length - 1, Math.max(0, highlighted + direction)) : Math.max(selected, 0);
      display(index);
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (open) choose(highlighted);
      else display();
      return;
    }
    if (event.key.length !== 1 || event.altKey || event.ctrlKey || event.metaKey || !options.length) return;
    const now = Date.now();
    const char = event.key.toLocaleLowerCase();
    const prior = typed.current;
    const text = now - prior.time < 700 && prior.text !== char ? prior.text + char : char;
    typed.current = { text, time: now };
    const start = open ? highlighted : Math.max(selected, 0);
    for (let offset = 1; offset <= options.length; offset++) {
      const index = (start + offset) % options.length;
      if (options[index].label.toLocaleLowerCase().startsWith(text)) {
        event.preventDefault();
        display(index);
        break;
      }
    }
  }

  return (
    <div ref={root} className={"select-field " + className} data-align={align} data-above={above ? "true" : undefined}>
      <button
        ref={trigger}
        type="button"
        role="combobox"
        aria-label={label}
        aria-expanded={open}
        aria-controls={open ? id + "-options" : undefined}
        aria-activedescendant={open ? itemId(highlighted) : undefined}
        className="select-trigger"
        disabled={!options.length}
        onClick={() => open ? setOpen(false) : display()}
        onKeyDown={handleKeys}
        onBlur={(event) => {
          if (event.relatedTarget && !root.current?.contains(event.relatedTarget)) setOpen(false);
        }}
      >
        {icon || (options[selected]?.badge && <span className="select-badge" aria-hidden="true">{options[selected].badge}</span>)}
        <span className="select-value">{options[selected]?.label || label}</span>
        {icon && <span className="select-compact-value" aria-hidden="true">{options[selected]?.badge}</span>}
        <span className="select-chevron" aria-hidden="true" />
      </button>
      {open && (
        <div className="select-popover">
          {showMenuTitle && <p className="select-menu-title" aria-hidden="true">{label}</p>}
          <div id={id + "-options"} role="listbox" aria-label={label} className="select-options">
            {options.map((option, index) => (
              <div
                id={itemId(index)}
                key={option.value}
                role="option"
                data-value={option.value}
                aria-selected={option.value === value}
                data-highlighted={highlighted === index ? "true" : undefined}
                className="select-option"
                onPointerMove={(event) => { if (event.pointerType === "mouse") setActive(index); }}
                onClick={() => { choose(index); trigger.current?.focus(); }}
              >
                {option.badge && <span className="select-badge" aria-hidden="true">{option.badge}</span>}
                <span className="select-option-text">{option.label}</span>
                {option.value === value && <span className="select-check" aria-hidden="true">✓</span>}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
