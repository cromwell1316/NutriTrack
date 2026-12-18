import { useEffect, useRef, useState } from "react";
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from "lucide-react";

interface DatePickerProps {
  value: string; // YYYY-MM-DD
  onChange: (value: string) => void;
}

const MONTHS_RU = [
  "Январь", "Февраль", "Март", "Апрель", "Май", "Июнь",
  "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь",
];
const DAYS_RU = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];

export function DatePicker({ value, onChange }: DatePickerProps) {
  const [open, setOpen] = useState(false);
  const [showYears, setShowYears] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const parsed = value ? new Date(`${value}T00:00:00Z`) : new Date();
  const [viewYear, setViewYear] = useState(parsed.getUTCFullYear());
  const [viewMonth, setViewMonth] = useState(parsed.getUTCMonth());

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setShowYears(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const daysInMonth = new Date(Date.UTC(viewYear, viewMonth + 1, 0)).getUTCDate();
  const firstDay = (new Date(Date.UTC(viewYear, viewMonth, 1)).getUTCDay() + 6) % 7;

  const formatted = value
    ? new Date(`${value}T00:00:00Z`).toLocaleDateString("ru-RU", { day: "2-digit", month: "2-digit", year: "numeric" })
    : "Выбрать дату";

  const shiftMonth = (delta: number) => {
    const d = new Date(Date.UTC(viewYear, viewMonth + delta, 1));
    setViewYear(d.getUTCFullYear());
    setViewMonth(d.getUTCMonth());
  };

  const currentYear = new Date().getFullYear();
  const years = Array.from({ length: 80 }, (_, i) => currentYear - i);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          setShowYears(false);
        }}
        className="flex items-center gap-2 rounded-lg border border-zinc-800 bg-[#0d0b14] px-3 py-1.5 text-sm text-zinc-100 transition hover:border-violet-500/50"
      >
        <span>{formatted}</span>
        <CalendarIcon className="h-4 w-4 text-violet-400" />
      </button>

      {open && (
        <div className="absolute right-0 z-50 mt-2 w-64 rounded-2xl border border-zinc-800 bg-[#191624] p-3 shadow-2xl">
          <div className="mb-2 flex items-center justify-between text-xs font-medium">
            <button
              type="button"
              onClick={() => (showYears ? setViewYear((y) => y - 12) : shiftMonth(-1))}
              className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-1.5">
              <span>{MONTHS_RU[viewMonth]}</span>
              <button
                type="button"
                onClick={() => setShowYears((v) => !v)}
                className={`rounded-md px-2 py-0.5 transition ${
                  showYears ? "bg-violet-600 text-white" : "bg-[#0d0b14] text-violet-300 hover:bg-zinc-800"
                }`}
              >
                {viewYear}
              </button>
            </div>
            <button
              type="button"
              onClick={() => (showYears ? setViewYear((y) => y + 12) : shiftMonth(1))}
              className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {showYears ? (
            <div className="grid max-h-48 grid-cols-3 gap-1 overflow-y-auto pr-1 text-center text-xs">
              {years.map((y) => (
                <button
                  key={y}
                  type="button"
                  onClick={() => {
                    setViewYear(y);
                    setShowYears(false);
                  }}
                  className={`rounded-lg py-1.5 transition ${
                    y === viewYear ? "bg-violet-600 font-semibold text-white" : "text-zinc-300 hover:bg-zinc-800"
                  }`}
                >
                  {y}
                </button>
              ))}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-7 gap-1 text-center text-[10px] text-zinc-500">
                {DAYS_RU.map((d) => (
                  <span key={d}>{d}</span>
                ))}
              </div>

              <div className="mt-1 grid grid-cols-7 gap-1 text-center text-xs">
                {Array.from({ length: firstDay }).map((_, i) => (
                  <span key={`empty-${i}`} />
                ))}
                {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((day) => {
                  const iso = `${viewYear}-${String(viewMonth + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
                  const isSelected = iso === value;
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => {
                        onChange(iso);
                        setOpen(false);
                      }}
                      className={`rounded-lg py-1 transition ${
                        isSelected ? "bg-violet-600 font-semibold text-white" : "text-zinc-200 hover:bg-zinc-800"
                      }`}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
