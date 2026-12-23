import { useEffect, useMemo, useRef, useState } from 'react';
import { Play, Pause, RotateCcw, Flag, Printer, Download } from 'lucide-react';
import {
  calculateEmi,
  calculateGst,
  convertUnit,
  evaluateMathExpression,
  type UnitCategory,
} from '../../utils/toolLogic';
import { downloadTextFile } from '../../utils/browser';
import { formatINR, formatIndianCompact } from '../../utils/i18n';

function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function FocusTimerTool() {
  const [tab, setTab] = useState<'pomodoro' | 'stopwatch' | 'countdown'>('pomodoro');
  const [focusMins, setFocusMins] = useState(25);
  const [breakMins, setBreakMins] = useState(5);
  const [pomoPhase, setPomoPhase] = useState<'focus' | 'break'>('focus');
  const [pomoLeft, setPomoLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);

  const [swSeconds, setSwSeconds] = useState(0);
  const [laps, setLaps] = useState<number[]>([]);

  const [cdInputMins, setCdInputMins] = useState(10);
  const [cdLeft, setCdLeft] = useState(10 * 60);

  const chimeRef = useRef<(() => void) | null>(null);
  chimeRef.current = () => {
    try {
      const ctx = new AudioContext();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 523.25;
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.6);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.6);
    } catch {
      // Web Audio optional
    }
  };

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      if (tab === 'pomodoro') {
        setPomoLeft((prev) => {
          if (prev <= 1) {
            chimeRef.current?.();
            const nextPhase = pomoPhase === 'focus' ? 'break' : 'focus';
            setPomoPhase(nextPhase);
            return (nextPhase === 'focus' ? focusMins : breakMins) * 60;
          }
          return prev - 1;
        });
      } else if (tab === 'stopwatch') {
        setSwSeconds((prev) => prev + 1);
      } else {
        setCdLeft((prev) => {
          if (prev <= 1) {
            chimeRef.current?.();
            setRunning(false);
            return 0;
          }
          return prev - 1;
        });
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, tab, pomoPhase, focusMins, breakMins]);

  const switchTab = (next: 'pomodoro' | 'stopwatch' | 'countdown') => {
    setRunning(false);
    setTab(next);
  };

  const displayTime = tab === 'pomodoro' ? pomoLeft : tab === 'stopwatch' ? swSeconds : cdLeft;

  return (
    <div className="space-y-6 max-w-xl">
      <div className="flex items-center gap-1 p-1 w-fit rounded-lg bg-zinc-200/70 dark:bg-zinc-900 border border-zinc-300/60 dark:border-zinc-800">
        {[
          { id: 'pomodoro' as const, label: 'Pomodoro' },
          { id: 'stopwatch' as const, label: 'Stopwatch' },
          { id: 'countdown' as const, label: 'Countdown' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => switchTab(t.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
              tab === t.id
                ? 'bg-white dark:bg-[#182236] text-zinc-900 dark:text-white shadow-sm'
                : 'text-zinc-600 dark:text-zinc-400'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="rounded-xl border border-zinc-300 dark:border-zinc-800 bg-zinc-50 dark:bg-[#080A0E] p-10 text-center space-y-6">
        {tab === 'pomodoro' && (
          <div className="text-xs font-medium text-sky-700 dark:text-sky-300 capitalize">
            {pomoPhase} Session
          </div>
        )}
        <div className="text-6xl sm:text-7xl font-mono font-semibold tabular-nums tracking-tight text-zinc-900 dark:text-white">
          {formatClock(displayTime)}
        </div>
        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => setRunning((r) => !r)}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-sky-300 hover:bg-sky-200 text-zinc-950 cursor-pointer"
          >
            {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            {running ? 'Pause' : 'Start'}
          </button>
          {tab === 'stopwatch' && running && (
            <button
              type="button"
              onClick={() => setLaps((prev) => [swSeconds, ...prev])}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#0B0D12] text-zinc-800 dark:text-zinc-200 cursor-pointer"
            >
              <Flag className="w-4 h-4" /> Lap
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setRunning(false);
              if (tab === 'pomodoro') { setPomoPhase('focus'); setPomoLeft(focusMins * 60); }
              else if (tab === 'stopwatch') { setSwSeconds(0); setLaps([]); }
              else setCdLeft(cdInputMins * 60);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#0B0D12] text-zinc-800 dark:text-zinc-200 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" /> Reset
          </button>
        </div>
      </div>

      {tab === 'pomodoro' && (
        <div className="grid grid-cols-2 gap-4 text-xs">
          <label className="space-y-1 text-zinc-600 dark:text-zinc-400">
            Focus minutes
            <input
              type="number"
              min={1}
              max={90}
              value={focusMins}
              onChange={(e) => {
                const v = Math.max(1, Math.min(90, Number(e.target.value) || 25));
                setFocusMins(v);
                if (!running && pomoPhase === 'focus') setPomoLeft(v * 60);
              }}
              className="w-full px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#0B0D12] text-zinc-900 dark:text-white font-mono tabular-nums"
            />
          </label>
          <label className="space-y-1 text-zinc-600 dark:text-zinc-400">
            Break minutes
            <input
              type="number"
              min={1}
              max={30}
              value={breakMins}
              onChange={(e) => {
                const v = Math.max(1, Math.min(30, Number(e.target.value) || 5));
                setBreakMins(v);
                if (!running && pomoPhase === 'break') setPomoLeft(v * 60);
              }}
              className="w-full px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#0B0D12] text-zinc-900 dark:text-white font-mono tabular-nums"
            />
          </label>
        </div>
      )}

      {tab === 'countdown' && (
        <label className="block max-w-xs space-y-1 text-xs text-zinc-600 dark:text-zinc-400">
          Minutes
          <input
            type="number"
            min={1}
            max={240}
            value={cdInputMins}
            onChange={(e) => {
              const v = Math.max(1, Math.min(240, Number(e.target.value) || 1));
              setCdInputMins(v);
              if (!running) setCdLeft(v * 60);
            }}
            className="w-full px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#0B0D12] text-zinc-900 dark:text-white font-mono tabular-nums"
          />
        </label>
      )}

      {tab === 'stopwatch' && laps.length > 0 && (
        <div className="rounded-xl border border-zinc-300 dark:border-zinc-800 divide-y divide-zinc-200 dark:divide-zinc-800 text-xs font-mono tabular-nums">
          {laps.map((lap, idx) => (
            <div key={idx} className="flex justify-between px-4 py-2.5 bg-white dark:bg-[#0B0D12]">
              <span className="text-zinc-500">Lap {laps.length - idx}</span>
              <span className="text-zinc-900 dark:text-white">{formatClock(lap)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const UNIT_OPTIONS: Record<UnitCategory, string[]> = {
  length: ['m', 'km', 'cm', 'mm', 'mi', 'yd', 'ft', 'in'],
  weight: ['kg', 'g', 'mg', 'lb', 'oz'],
  temperature: ['C', 'F', 'K'],
  data: ['B', 'KB', 'MB', 'GB', 'TB'],
};

export function CalculatorSuiteTool() {
  const [tab, setTab] = useState<'calc' | 'units' | 'gst' | 'emi'>('calc');
  const [expr, setExpr] = useState('(1250 * 1.18) + (450 / 3)');
  const calcRes = useMemo(() => evaluateMathExpression(expr), [expr]);

  const [uCat, setUCat] = useState<UnitCategory>('length');
  const [uVal, setUVal] = useState(5);
  const [uFrom, setUFrom] = useState('km');
  const [uTo, setUTo] = useState('mi');
  const unitResult = useMemo(() => convertUnit(uVal, uCat, uFrom, uTo), [uVal, uCat, uFrom, uTo]);

  const [gstAmt, setGstAmt] = useState(10000);
  const [gstRate, setGstRate] = useState(18);
  const [gstMode, setGstMode] = useState<'add' | 'remove'>('add');
  const gstRes = useMemo(() => calculateGst(gstAmt, gstRate, gstMode), [gstAmt, gstRate, gstMode]);

  const [emiPrincipal, setEmiPrincipal] = useState(500000);
  const [emiRate, setEmiRate] = useState(9.5);
  const [emiMonths, setEmiMonths] = useState(36);
  const emiRes = useMemo(() => calculateEmi(emiPrincipal, emiRate, emiMonths), [emiPrincipal, emiRate, emiMonths]);

  return (
    <div className="space-y-6 max-w-2xl">
      <div className="flex flex-wrap items-center gap-1 p-1 w-fit rounded-lg bg-zinc-200/70 dark:bg-zinc-900 border border-zinc-300/60 dark:border-zinc-800">
        {[
          { id: 'calc' as const, label: 'Calculator' },
          { id: 'units' as const, label: 'Unit Converter' },
          { id: 'gst' as const, label: 'GST (India)' },
          { id: 'emi' as const, label: 'EMI Loan' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
              tab === t.id
                ? 'bg-white dark:bg-[#182236] text-zinc-900 dark:text-white shadow-sm'
                : 'text-zinc-600 dark:text-zinc-400'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'calc' && (
        <div className="space-y-4">
          <input
            aria-label="Math expression"
            type="text"
            value={expr}
            onChange={(e) => setExpr(e.target.value)}
            placeholder="e.g. (250 + 40) * 1.18"
            className="w-full px-4 py-3 font-mono text-base rounded-xl border border-zinc-300 dark:border-zinc-800 bg-white dark:bg-[#080A0E] text-zinc-900 dark:text-white"
          />
          <div className="p-6 rounded-xl border border-zinc-300 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0B0D12]">
            <div className="text-xs text-zinc-500 mb-1">Result</div>
            {calcRes.ok ? (
              <div className="text-3xl font-mono font-semibold tabular-nums text-zinc-900 dark:text-white">
                {calcRes.value.toLocaleString()}
              </div>
            ) : (
              <div className="text-sm text-rose-500">{calcRes.error}</div>
            )}
          </div>
          <p className="text-xs text-zinc-500">Supports +, −, *, /, %, ^, and parentheses using a safe parser.</p>
        </div>
      )}

      {tab === 'units' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {(['length', 'weight', 'temperature', 'data'] as UnitCategory[]).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setUCat(cat);
                  setUFrom(UNIT_OPTIONS[cat][0]);
                  setUTo(UNIT_OPTIONS[cat][1]);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border capitalize cursor-pointer ${
                  uCat === cat
                    ? 'border-sky-400 bg-sky-300/10 text-sky-700 dark:text-sky-300'
                    : 'border-zinc-300 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
          <div className="grid sm:grid-cols-3 gap-3">
            <input
              type="number"
              aria-label="Value to convert"
              value={uVal}
              onChange={(e) => setUVal(Number(e.target.value) || 0)}
              className="px-3.5 py-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#080A0E] font-mono tabular-nums"
            />
            <select
              aria-label="From unit"
              value={uFrom}
              onChange={(e) => setUFrom(e.target.value)}
              className="px-3 py-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#0B0D12]"
            >
              {UNIT_OPTIONS[uCat].map((u) => <option key={u} value={u}>{u}</option>)}
            </select>
            <select
              aria-label="To unit"
              value={uTo}
              onChange={(e) => setUTo(e.target.value)}
              className="px-3 py-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#0B0D12]"
            >
              {UNIT_OPTIONS[uCat].map((u) => <option key={u} value={u}>{u}</option>)}
            </select>
          </div>
          <div className="p-6 rounded-xl border border-zinc-300 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0B0D12] font-mono tabular-nums">
            <span className="text-zinc-500 text-sm">{uVal} {uFrom} = </span>
            <span className="text-2xl font-semibold text-zinc-900 dark:text-white">{unitResult.toLocaleString()} {uTo}</span>
          </div>
        </div>
      )}

      {tab === 'gst' && (
        <div className="space-y-4">
          <div className="grid sm:grid-cols-3 gap-3">
            <label className="space-y-1 text-xs text-zinc-500">
              Amount (INR)
              <input
                type="number"
                inputMode="decimal"
                value={gstAmt}
                onChange={(e) => setGstAmt(Number(e.target.value) || 0)}
                className="w-full min-h-[44px] px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#080A0E] font-mono text-zinc-900 dark:text-white tabular-nums"
              />
            </label>
            <label className="space-y-1 text-xs text-zinc-500">
              GST Rate (%)
              <select
                value={gstRate}
                onChange={(e) => setGstRate(Number(e.target.value))}
                className="w-full min-h-[44px] px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#0B0D12] text-zinc-900 dark:text-white"
              >
                {[5, 12, 18, 28, 40].map((r) => <option key={r} value={r}>{r}%</option>)}
              </select>
            </label>
            <label className="space-y-1 text-xs text-zinc-500">
              Mode
              <select
                value={gstMode}
                onChange={(e) => setGstMode(e.target.value as 'add' | 'remove')}
                className="w-full min-h-[44px] px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#0B0D12] text-zinc-900 dark:text-white"
              >
                <option value="add">GST Exclusive (Add)</option>
                <option value="remove">GST Inclusive (Remove)</option>
              </select>
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 tabular-nums">
            <div className="p-4 rounded-xl border border-zinc-300 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0B0D12]">
              <div className="text-xs text-zinc-500">Base</div>
              <div className="text-lg font-mono font-semibold mt-1">{formatINR(gstRes.baseAmount)}</div>
            </div>
            <div className="p-4 rounded-xl border border-zinc-300 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0B0D12]">
              <div className="text-xs text-zinc-500">GST ({gstRate}%)</div>
              <div className="text-lg font-mono font-semibold mt-1">{formatINR(gstRes.gstAmount)}</div>
            </div>
            <div className="p-4 rounded-xl border border-zinc-300 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0B0D12]">
              <div className="text-xs text-zinc-500">Total</div>
              <div className="text-lg font-mono font-semibold text-sky-700 dark:text-sky-300 mt-1">{formatINR(gstRes.totalAmount)}</div>
              {gstRes.totalAmount >= 100000 && (
                <div className="text-[11px] text-zinc-500 mt-0.5">{formatIndianCompact(gstRes.totalAmount)}</div>
              )}
            </div>
          </div>
          <p className="text-xs text-zinc-500">
            Verify applicable rates against official notifications. India’s GST shifted mainly to 5% and 18% (plus 40% for specified goods) from 22 September 2025.
          </p>
        </div>
      )}

      {tab === 'emi' && (
        <div className="space-y-4">
          <div className="grid sm:grid-cols-3 gap-3">
            <label className="space-y-1 text-xs text-zinc-500">
              Principal (INR)
              <input
                type="number"
                inputMode="numeric"
                value={emiPrincipal}
                onChange={(e) => setEmiPrincipal(Number(e.target.value) || 0)}
                className="w-full min-h-[44px] px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#080A0E] font-mono text-zinc-900 dark:text-white tabular-nums"
              />
            </label>
            <label className="space-y-1 text-xs text-zinc-500">
              Annual Rate (%)
              <input
                type="number"
                inputMode="decimal"
                step={0.1}
                value={emiRate}
                onChange={(e) => setEmiRate(Number(e.target.value) || 0)}
                className="w-full min-h-[44px] px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#080A0E] font-mono text-zinc-900 dark:text-white tabular-nums"
              />
            </label>
            <label className="space-y-1 text-xs text-zinc-500">
              Tenure (Months)
              <input
                type="number"
                inputMode="numeric"
                min={1}
                value={emiMonths}
                onChange={(e) => setEmiMonths(Number(e.target.value) || 1)}
                className="w-full min-h-[44px] px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#080A0E] font-mono text-zinc-900 dark:text-white tabular-nums"
              />
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 tabular-nums">
            <div className="p-4 rounded-xl border border-zinc-300 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0B0D12]">
              <div className="text-xs text-zinc-500">Monthly EMI</div>
              <div className="text-lg font-mono font-semibold text-sky-700 dark:text-sky-300 mt-1">{formatINR(Math.round(emiRes.monthlyEmi), 0)}</div>
            </div>
            <div className="p-4 rounded-xl border border-zinc-300 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0B0D12]">
              <div className="text-xs text-zinc-500">Total Interest</div>
              <div className="text-lg font-mono font-semibold mt-1">{formatINR(Math.round(emiRes.totalInterest), 0)}</div>
              {emiRes.totalInterest >= 100000 && (
                <div className="text-[11px] text-zinc-500 mt-0.5">{formatIndianCompact(emiRes.totalInterest)}</div>
              )}
            </div>
            <div className="p-4 rounded-xl border border-zinc-300 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0B0D12]">
              <div className="text-xs text-zinc-500">Total Payment</div>
              <div className="text-lg font-mono font-semibold mt-1">{formatINR(Math.round(emiRes.totalPayment), 0)}</div>
              {emiRes.totalPayment >= 100000 && (
                <div className="text-[11px] text-zinc-500 mt-0.5">{formatIndianCompact(emiRes.totalPayment)}</div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function ResumeBuilderTool({ onSaveProject }: { onSaveProject?: (content: string) => void }) {
  const [name, setName] = useState('Aarav Sharma');
  const [headline, setHeadline] = useState('Full-Stack Product Engineer');
  const [email, setEmail] = useState('aarav@example.com');
  const [location, setLocation] = useState('Bengaluru, India');
  const [summary, setSummary] = useState(
    'Product-minded engineer with 5 years of experience designing TypeScript web applications, accessible design systems, and payment integrations.',
  );
  const [experience, setExperience] = useState(
    'Senior Engineer · Horizon Labs (2023–Present)\nBuilt modular customer workspace serving 40K monthly users with sub-200ms interactions.\n\nSoftware Engineer · Northstar Digital (2021–2023)\nLed Stripe billing rollout and developer CLI tooling across 4 product squads.',
  );
  const [education, setEducation] = useState('B.Tech Computer Science · NIT Surathkal (2017–2021)');
  const [skills, setSkills] = useState('TypeScript, React, Node.js, Tailwind CSS, PostgreSQL, Stripe, Accessibility');

  const exportJson = () => {
    downloadTextFile(
      `${name.toLowerCase().replace(/\s+/g, '-') || 'resume'}.json`,
      JSON.stringify({ name, headline, email, location, summary, experience, education, skills }, null, 2),
      'application/json',
    );
  };

  return (
    <div className="grid lg:grid-cols-2 gap-6 items-start">
      <div className="space-y-3">
        <div className="grid sm:grid-cols-2 gap-3">
          <label className="space-y-1 text-xs text-zinc-500">
            Full Name
            <input value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#080A0E] text-sm text-zinc-900 dark:text-white" />
          </label>
          <label className="space-y-1 text-xs text-zinc-500">
            Headline
            <input value={headline} onChange={(e) => setHeadline(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#080A0E] text-sm text-zinc-900 dark:text-white" />
          </label>
          <label className="space-y-1 text-xs text-zinc-500">
            Email
            <input value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#080A0E] text-sm text-zinc-900 dark:text-white" />
          </label>
          <label className="space-y-1 text-xs text-zinc-500">
            Location
            <input value={location} onChange={(e) => setLocation(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#080A0E] text-sm text-zinc-900 dark:text-white" />
          </label>
        </div>
        <label className="block space-y-1 text-xs text-zinc-500">
          Professional Summary
          <textarea rows={3} value={summary} onChange={(e) => setSummary(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#080A0E] text-sm text-zinc-900 dark:text-white resize-none" />
        </label>
        <label className="block space-y-1 text-xs text-zinc-500">
          Experience
          <textarea rows={5} value={experience} onChange={(e) => setExperience(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#080A0E] text-sm text-zinc-900 dark:text-white resize-none" />
        </label>
        <label className="block space-y-1 text-xs text-zinc-500">
          Education
          <input value={education} onChange={(e) => setEducation(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#080A0E] text-sm text-zinc-900 dark:text-white" />
        </label>
        <label className="block space-y-1 text-xs text-zinc-500">
          Skills
          <input value={skills} onChange={(e) => setSkills(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#080A0E] text-sm text-zinc-900 dark:text-white" />
        </label>

        <div className="flex flex-wrap gap-2 pt-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-sky-300 hover:bg-sky-200 text-zinc-950 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" /> Export PDF (Print)
          </button>
          <button
            type="button"
            onClick={exportJson}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#0B0D12] text-zinc-800 dark:text-zinc-200 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Export JSON
          </button>
          {onSaveProject && (
            <button
              type="button"
              onClick={() => onSaveProject(JSON.stringify({ name, headline, email, location, summary, experience, education, skills }, null, 2))}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#0B0D12] text-zinc-800 dark:text-zinc-200 cursor-pointer"
            >
              Save Draft
            </button>
          )}
        </div>
      </div>

      <div
        id="resume-print-surface"
        className="rounded-xl border border-zinc-300 dark:border-zinc-800 bg-white text-zinc-900 p-8 shadow-sm space-y-5"
      >
        <div className="border-b border-zinc-200 pb-4">
          <h2 className="text-2xl font-bold font-display text-zinc-900">{name || 'Your Name'}</h2>
          <p className="text-sm font-medium text-orange-700 mt-0.5">{headline}</p>
          <p className="text-xs text-zinc-500 mt-1.5">
            {email} · {location}
          </p>
        </div>

        <section className="space-y-1.5">
          <h3 className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">Summary</h3>
          <p className="text-xs leading-relaxed text-zinc-700">{summary}</p>
        </section>

        <section className="space-y-1.5">
          <h3 className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">Experience</h3>
          <p className="text-xs leading-relaxed text-zinc-700 whitespace-pre-line">{experience}</p>
        </section>

        <section className="space-y-1.5">
          <h3 className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">Education</h3>
          <p className="text-xs text-zinc-700">{education}</p>
        </section>

        <section className="space-y-1.5">
          <h3 className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">Skills</h3>
          <p className="text-xs leading-relaxed text-zinc-700">{skills}</p>
        </section>
      </div>
    </div>
  );
}
