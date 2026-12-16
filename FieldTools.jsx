import React from "react";
import {
  ChevronUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CalendarDays,
} from "lucide-react";
export function NumberField({ value, placeholder, change, min = 0 }) {
  const step = (delta) =>
    change(String(Math.max(min, (Number(value) || 0) + delta)));
  return (
    <span className="numberField">
      <input
        type="number"
        min={min}
        placeholder={placeholder}
        value={value}
        onChange={(e) => change(e.target.value)}
      />
      <span>
        <button
          type="button"
          aria-label="Increase"
          tabIndex={-1}
          onClick={() => step(1)}
        >
          <ChevronUp />
        </button>
        <button
          type="button"
          aria-label="Decrease"
          tabIndex={-1}
          onClick={() => step(-1)}
        >
          <ChevronDown />
        </button>
      </span>
    </span>
  );
}
const iso = (d) =>
  [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
export function DateField({ value, change, label }) {
  const ref = React.useRef(),
    trigger = React.useRef();
  const [month, setMonth] = React.useState(new Date());
  const start = new Date(month.getFullYear(), month.getMonth(), 1),
    offset = (start.getDay() + 6) % 7;
  const end = new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate();
  const shift = (n) =>
    setMonth(new Date(start.getFullYear(), start.getMonth() + n, 1));
  function choose(v) {
    ref.current.hidePopover();
    trigger.current.focus();
    change(v);
  }
  function toggle() {
    const box = ref.current;
    if (box.matches(":popover-open")) {
      box.hidePopover();
      return;
    }
    setMonth(value ? new Date(value + "T12:00:00") : new Date());
    const pos = trigger.current.getBoundingClientRect();
    box.style.left = Math.max(8, Math.min(innerWidth - 282, pos.left)) + "px";
    box.style.top =
      Math.max(8, Math.min(innerHeight - 324, pos.bottom + 5)) + "px";
    box.showPopover();
    requestAnimationFrame(() =>
      box
        .querySelector("[aria-pressed=true],.today")
        ?.focus({ preventScroll: true }),
    );
  }
  return (
    <div className="dateRow">
      <span>{label}</span>
      <button
        type="button"
        ref={trigger}
        aria-label={label + " date"}
        onClick={toggle}
        aria-haspopup="dialog"
      >
        <CalendarDays />
        {value || "Any date"}
      </button>
      <div
        ref={ref}
        className="calendar"
        role="dialog"
        aria-label={label + " calendar"}
        popover="auto"
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            ref.current.hidePopover();
            trigger.current.focus();
            return;
          }
          const step = {
            ArrowLeft: -1,
            ArrowRight: 1,
            ArrowUp: -7,
            ArrowDown: 7,
          }[e.key];
          if (step && e.target.dataset.day) {
            e.preventDefault();
            const d = new Date(
              start.getFullYear(),
              start.getMonth(),
              Number(e.target.dataset.day) + step,
            );
            setMonth(d);
            requestAnimationFrame(() =>
              ref.current
                ?.querySelector('[data-day="' + d.getDate() + '"]')
                ?.focus(),
            );
          }
        }}
      >
        <div className="bar">
          <button aria-label="Previous month" onClick={() => shift(-1)}>
            <ChevronLeft />
          </button>
          <strong>
            {start.toLocaleDateString("en-US", {
              month: "long",
              year: "numeric",
            })}
          </strong>
          <button aria-label="Next month" onClick={() => shift(1)}>
            <ChevronRight />
          </button>
        </div>
        <div className="days">
          {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((day) => (
            <small key={day}>{day}</small>
          ))}
          {Array.from({ length: end }, (_, i) => {
            const date = iso(
              new Date(start.getFullYear(), start.getMonth(), i + 1),
            );
            return (
              <button
                key={i}
                style={i ? undefined : { gridColumnStart: offset + 1 }}
                data-day={i + 1}
                className={date === iso(new Date()) ? "today" : ""}
                aria-pressed={date === value}
                aria-label={date}
                onClick={() => choose(date)}
              >
                {i + 1}
              </button>
            );
          })}
        </div>
        <div className="bar">
          <button onClick={() => choose("")}>Clear</button>
          <button onClick={() => choose(iso(new Date()))}>Today</button>
        </div>
      </div>
    </div>
  );
}
