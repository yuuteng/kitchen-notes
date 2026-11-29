import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { api, formatDate, type Method, type Shot, type ShotInput } from '../lib/api';
import { EASE, useNewEvent } from '../lib/hooks';
import CoffeeCharts from '../components/CoffeeCharts';

type NumKey = 'grind' | 'dose' | 'time_s' | 'yield_g' | 'pressure' | 'temp' | 'juice_g' | 'water_g' | 'syrup_g' | 'ice_g' | 'score';

interface Field {
  key: NumKey;
  label: string;
  /** Prefix in the history line, where a bare number would not say what it is. */
  short?: string;
  unit: string;
  step: number;
  min: number;
  max: number;
  digits: number;
  initial: number;
}

const FIELDS: Record<Method, Field[]> = {
  espresso: [
    { key: 'grind', label: '研磨度', short: '研磨', unit: '', step: 0.1, min: 0, max: 40, digits: 1, initial: 1.8 },
    { key: 'dose', label: '粉量', unit: 'g', step: 0.5, min: 5, max: 30, digits: 1, initial: 18 },
    { key: 'time_s', label: '时间', unit: 's', step: 1, min: 5, max: 90, digits: 0, initial: 28 },
    { key: 'yield_g', label: '液量', unit: 'g', step: 1, min: 5, max: 120, digits: 0, initial: 36 },
    { key: 'pressure', label: '压力', unit: 'bar', step: 0.5, min: 1, max: 15, digits: 1, initial: 9 },
    { key: 'score', label: '评分', unit: '/10', step: 1, min: 1, max: 10, digits: 0, initial: 7 },
  ],
  pourover: [
    { key: 'grind', label: '研磨度', short: '研磨', unit: '', step: 0.1, min: 0, max: 40, digits: 1, initial: 2.3 },
    { key: 'dose', label: '粉量', unit: 'g', step: 0.5, min: 5, max: 60, digits: 1, initial: 15 },
    { key: 'yield_g', label: '注水量', unit: 'g', step: 5, min: 50, max: 900, digits: 0, initial: 240 },
    { key: 'temp', label: '水温', unit: '°C', step: 1, min: 70, max: 100, digits: 0, initial: 92 },
    { key: 'time_s', label: '时间', unit: '', step: 5, min: 30, max: 600, digits: 0, initial: 150 },
    { key: 'score', label: '评分', unit: '/10', step: 1, min: 1, max: 10, digits: 0, initial: 7 },
  ],
  // Coffee mixed with juice. Everything is weighed in grams; `yield_g` is the coffee that goes in.
  fruit: [
    { key: 'yield_g', label: '咖啡液', short: '咖啡', unit: 'g', step: 5, min: 10, max: 300, digits: 0, initial: 40 },
    { key: 'juice_g', label: '果汁', short: '果汁', unit: 'g', step: 10, min: 0, max: 600, digits: 0, initial: 150 },
    { key: 'water_g', label: '水 / 气泡水', short: '水', unit: 'g', step: 10, min: 0, max: 500, digits: 0, initial: 0 },
    { key: 'syrup_g', label: '糖浆', short: '糖浆', unit: 'g', step: 5, min: 0, max: 80, digits: 0, initial: 10 },
    { key: 'ice_g', label: '冰块', short: '冰', unit: 'g', step: 10, min: 0, max: 500, digits: 0, initial: 120 },
    { key: 'score', label: '评分', unit: '/10', step: 1, min: 1, max: 10, digits: 0, initial: 7 },
  ],
};

const METHODS: Method[] = ['espresso', 'pourover', 'fruit'];
const METHOD_LABEL: Record<Method, string> = { espresso: '意式', pourover: '手冲', fruit: '果咖' };
const METHOD_TITLE: Record<Method, string> = { espresso: '意式浓缩', pourover: '手冲', fruit: '果咖' };
// The five-step scale runs from -2 to 2. For fruit coffee it rates the balance between juice and coffee.
const BREW_TASTES = ['很酸', '偏酸', '平衡', '偏苦', '很苦'];
const TASTES: Record<Method, string[]> = { espresso: BREW_TASTES, pourover: BREW_TASTES, fruit: ['果味重', '偏果味', '平衡', '偏咖啡', '咖啡重'] };
const QUICK_EXAMPLE: Record<Method, string> = {
  espresso: '示例：耶加雪菲，粉量 18 g，研磨度 1.7，30 秒出液 38 g，9 bar，略苦',
  pourover: '示例：瑰夏，粉量 15 g，研磨度 2.3，水温 92 度，注水 240 g，2 分 30 秒，偏酸',
  fruit: '示例：橙汁美式，耶加雪菲浓缩 40 g，橙汁 150 g，冰块 120 g，糖浆 10 g，果味偏重',
};
const mmss = (v: number) => `${Math.floor(v / 60)}:${String(Math.round(v % 60)).padStart(2, '0')}`;

type Values = Record<NumKey, number>;

const defaults = (method: Method): Values => {
  const v = { grind: 0, dose: 0, time_s: 0, yield_g: 0, pressure: 0, temp: 0, juice_g: 0, water_g: 0, syrup_g: 0, ice_g: 0, score: 0 };
  for (const f of FIELDS[method]) v[f.key] = f.initial;
  return v;
};

function hintFor(method: Method, taste: number, v: Values): string {
  if (method === 'fruit') {
    if (taste === 0) return '风味平衡。建议保持当前配比，每次仅调整一项用量。';
    if (taste < 0) return v.juice_g >= 20 ? '果味盖过咖啡：建议下一杯果汁减少 20 g，其余用量不变。' : '果味盖过咖啡：建议下一杯咖啡液增加 10 g，其余用量不变。';
    return '咖啡味偏重：建议下一杯果汁增加 20 g，其余用量不变。';
  }
  if (taste === 0) return '口感平衡。建议保持当前参数，每次仅调整一项变量。';
  if (method === 'espresso') {
    if (taste < 0) return v.time_s < 25 ? '偏酸且萃取偏快：建议下一杯将研磨度调细 0.1，其余参数不变。' : '偏酸、萃取时间正常：建议下一杯液量增加 2 g，其余参数不变。';
    return v.time_s > 30 ? '偏苦且萃取偏慢：建议下一杯将研磨度调粗 0.1，其余参数不变。' : '偏苦、萃取时间正常：建议下一杯液量减少 2 g，其余参数不变。';
  }
  if (taste < 0) return v.time_s < 120 ? '偏酸且流速偏快：建议下一杯将研磨度调细 0.1，其余参数不变。' : '偏酸、冲煮时间正常：建议下一杯水温提高 2°C，其余参数不变。';
  return v.time_s > 180 ? '偏苦且流速偏慢：建议下一杯将研磨度调粗 0.1，其余参数不变。' : '偏苦、冲煮时间正常：建议下一杯水温降低 2°C，其余参数不变。';
}

/** What changed between two consecutive shots, e.g. "研磨度 1.8→1.7". */
function diffOf(method: Method, prev: Shot | undefined, cur: Shot): string[] {
  if (!prev) return [];
  const out: string[] = [];
  for (const f of FIELDS[method]) {
    if (f.key === 'score') continue;
    const a = prev[f.key];
    const b = cur[f.key];
    if (a === null || b === null || a === b) continue;
    const show = (n: number) => (f.key === 'time_s' && method === 'pourover' ? mmss(n) : Number(n.toFixed(f.digits)).toString());
    out.push(`${f.label} ${show(a)}→${show(b)}`);
  }
  if (method === 'fruit' && prev.fruit !== cur.fruit && cur.fruit) out.push(`更换水果：${cur.fruit}`);
  if (prev.bean !== cur.bean && cur.bean) out.push(`更换咖啡豆：${cur.bean}`);
  return out;
}

/** A name with one-tap choices from earlier records. Same card language as the steppers: centred label, large value. */
function NameCard({ id, label, value, placeholder, options, compact, onChange }: { id: string; label: string; value: string; placeholder: string; options: string[]; compact: boolean; onChange: (v: string) => void }) {
  return (
    <div className="glass flex min-w-0 flex-col items-center gap-0.5 rounded-[20px] px-3 pb-3 pt-2.5 transition-colors duration-300 focus-within:border-accent/70">
      <label htmlFor={id} className="text-xs text-sub">
        {label}
      </label>
      <input
        id={id}
        className={`w-full min-w-0 bg-transparent text-center font-extrabold outline-none placeholder:font-semibold placeholder:text-[#8f879b] ${compact ? 'text-xl lg:text-2xl' : 'text-2xl lg:text-[28px]'}`}
        value={value}
        maxLength={60}
        placeholder={placeholder}
        autoComplete="off"
        enterKeyHint="done"
        onChange={(e) => onChange(e.target.value)}
      />
      {options.length > 0 && (
        <div className="mt-2 flex flex-wrap justify-center gap-1.5">
          {options.map((o) => (
            <button key={o} onClick={() => onChange(o)} className="h-9 max-w-full truncate rounded-full bg-white/10 px-3.5 text-[13px] font-semibold text-sub active:bg-white/20">
              {o}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function Coffee() {
  const [shots, setShots] = useState<Shot[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [method, setMethod] = useState<Method>('espresso');
  const [values, setValues] = useState<Values>(() => defaults('espresso'));
  const [taste, setTaste] = useState(0);
  const [bean, setBean] = useState('');
  const [fruit, setFruit] = useState('');
  const [note, setNote] = useState('');
  const [onlyBean, setOnlyBean] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [quick, setQuick] = useState(false);
  const [quickText, setQuickText] = useState('');
  const [thinking, setThinking] = useState(false);
  const [confirmId, setConfirmId] = useState<number | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);

  const load = useCallback(() => {
    setLoadError('');
    api
      .listShots()
      .then(setShots)
      .catch((e: Error) => setLoadError(e.message));
  }, []);
  useEffect(load, [load]);

  const ofMethod = useMemo(() => (shots ?? []).filter((s) => s.method === method), [shots, method]);

  // Start each cup from the previous one, so only the changed parameter needs touching.
  const prefill = useCallback((m: Method, list: Shot[]) => {
    const last = [...list].reverse().find((s) => s.method === m);
    const v = defaults(m);
    if (last) for (const f of FIELDS[m]) if (last[f.key] !== null) v[f.key] = last[f.key] as number;
    setValues(v);
    setBean(last?.bean ?? '');
    setFruit(last?.fruit ?? '');
    setTaste(0);
    setNote('');
  }, []);

  const [prefilled, setPrefilled] = useState(false);
  useEffect(() => {
    if (shots && !prefilled) {
      prefill(method, shots);
      setPrefilled(true);
    }
  }, [shots, prefilled, method, prefill]);

  const switchMethod = (m: Method) => {
    setEditingId(null);
    setMethod(m);
    prefill(m, shots ?? []);
  };

  const openQuick = useCallback(() => {
    setQuick(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);
  useNewEvent(openQuick);

  // Most recently used first.
  const beans = useMemo(() => [...new Set((shots ?? []).map((s) => s.bean).filter(Boolean).reverse())], [shots]);
  const isFruit = method === 'fruit';
  const otherBeans = beans.filter((b) => b !== bean.trim()).slice(0, isFruit ? 4 : 6);
  const fruits = useMemo(() => [...new Set((shots ?? []).map((s) => s.fruit).filter(Boolean).reverse())], [shots]);
  const otherFruits = fruits.filter((x) => x !== fruit.trim()).slice(0, 4);

  // The charts compare like with like: one bean for brewing, one fruit for fruit coffee.
  const groupName = (isFruit ? fruit : bean).trim();
  const groupWord = isFruit ? '水果' : '咖啡豆';
  const charted = useMemo(() => {
    const same = ofMethod.filter((s) => (isFruit ? s.fruit : s.bean) === groupName);
    return onlyBean && groupName && same.length > 0 ? same : ofMethod;
  }, [ofMethod, isFruit, groupName, onlyBean]);
  const filteredByBean = charted !== ofMethod;
  const hasGroup = !!groupName && ofMethod.some((s) => (isFruit ? s.fruit : s.bean) === groupName);

  const ratio = values.dose > 0 ? values.yield_g / values.dose : 0;
  /** Juice per unit of coffee. */
  const mix = values.yield_g > 0 ? values.juice_g / values.yield_g : 0;

  const step = (f: Field, dir: 1 | -1) =>
    setValues((v) => ({ ...v, [f.key]: Math.max(f.min, Math.min(f.max, Math.round((v[f.key] + dir * f.step) * 10) / 10)) }));

  const save = async () => {
    setSaving(true);
    setError('');
    const keys = new Set(FIELDS[method].map((f) => f.key));
    const pick = (k: NumKey) => (keys.has(k) ? values[k] : null);
    const input: ShotInput = {
      method,
      bean: bean.trim(),
      roast_date: null,
      grind: pick('grind'),
      dose: pick('dose'),
      time_s: pick('time_s'),
      yield_g: pick('yield_g'),
      pressure: pick('pressure'),
      temp: pick('temp'),
      fruit: isFruit ? fruit.trim() : '',
      juice_g: pick('juice_g'),
      water_g: pick('water_g'),
      syrup_g: pick('syrup_g'),
      ice_g: pick('ice_g'),
      score: pick('score'),
      taste,
      note: note.trim(),
    };
    try {
      if (editingId !== null) {
        const saved = await api.updateShot(editingId, input);
        setShots((list) => (list ?? []).map((s) => (s.id === saved.id ? saved : s)));
        setEditingId(null);
        setToast('记录已更新');
      } else {
        const saved = await api.createShot(input);
        const next = [...(shots ?? []), saved];
        setShots(next);
        setToast(`已保存，第 ${next.filter((s) => s.method === method).length} 条${METHOD_LABEL[method]}记录`);
      }
      setNote('');
      setTimeout(() => setToast(''), 2200);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const runQuick = async () => {
    setThinking(true);
    setError('');
    try {
      const out = await api.extractShot(quickText);
      const m = out.method;
      setMethod(m);
      setValues((prev) => {
        const v = m === method ? { ...prev } : defaults(m);
        for (const f of FIELDS[m]) {
          const got = out[f.key];
          if (typeof got === 'number') v[f.key] = Math.max(f.min, Math.min(f.max, got));
        }
        return v;
      });
      if (out.bean) setBean(out.bean);
      if (m === 'fruit' && out.fruit) setFruit(out.fruit);
      if (typeof out.taste === 'number') setTaste(Math.max(-2, Math.min(2, Math.round(out.taste))));
      if (out.note) setNote(out.note);
      setQuick(false);
      setQuickText('');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setThinking(false);
    }
  };

  const remove = async (id: number) => {
    if (confirmId !== id) return setConfirmId(id);
    try {
      await api.deleteShot(id);
      setShots((list) => (list ?? []).filter((s) => s.id !== id));
      if (editingId === id) setEditingId(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setConfirmId(null);
    }
  };

  const startEdit = (s: Shot) => {
    const v = defaults(s.method);
    for (const f of FIELDS[s.method]) if (s[f.key] !== null) v[f.key] = s[f.key] as number;
    setValues(v);
    setBean(s.bean);
    setFruit(s.fruit ?? '');
    setTaste(s.taste ?? 0);
    setNote(s.note ?? '');
    setEditingId(s.id);
    setError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const cancelEdit = () => {
    setEditingId(null);
    prefill(method, shots ?? []);
  };

  const editingShot = (shots ?? []).find((s) => s.id === editingId);
  const history = [...ofMethod].reverse().slice(0, 30);

  return (
    <div className="flex flex-col gap-4 lg:gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-[13px] font-semibold text-sub">{isFruit ? [fruit.trim() || '未填写水果', bean.trim()].filter(Boolean).join(' · ') : bean.trim() || '未填写咖啡豆'}</div>
          <h1 className="text-[30px] font-extrabold lg:text-4xl">{METHOD_TITLE[method]}</h1>
        </div>
        <div className="flex items-center gap-3">
          <div className="text-right">
            <div className="text-xs text-sub">{isFruit ? '咖啡 : 果汁' : '粉液比'}</div>
            <div className="text-xl font-extrabold tabular-nums">1 : {(isFruit ? mix : ratio).toFixed(1)}</div>
          </div>
          <button onClick={() => api.exportCsv().catch((e: Error) => setError(e.message))} className="btn-ghost hidden h-[46px] !rounded-2xl px-4 text-[15px] lg:block">
            导出 CSV
          </button>
        </div>
      </div>

      <div className="relative flex h-11 rounded-xl bg-white/[.08] p-[3px]">
        <motion.div className="absolute bottom-[3px] left-[3px] top-[3px] w-[calc((100%-6px)/3)] rounded-[9px] bg-accent" animate={{ x: `${METHODS.indexOf(method) * 100}%` }} transition={{ duration: 0.4, ease: EASE }} />
        {METHODS.map((m) => (
          <button key={m} aria-pressed={method === m} onClick={() => switchMethod(m)} className={`relative flex-1 text-[15px] font-bold transition-colors duration-300 ${method === m ? 'text-accent-ink' : 'text-sub'}`}>
            {METHOD_LABEL[m]}
          </button>
        ))}
      </div>

      {loadError && (
        <div role="alert" className="glass flex flex-col items-start gap-3 rounded-3xl p-5">
          <p>{loadError}</p>
          <button onClick={load} className="btn-ghost h-11 px-5 text-[15px]">
            重试
          </button>
        </div>
      )}

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:gap-6">
        <div className="min-w-0 lg:flex-1">
          <CoffeeCharts method={method} shots={charted} current={{ grind: values.grind, time_s: values.time_s, ratio, mix, score: values.score }} />
          {hasGroup && (
            <button aria-pressed={onlyBean} onClick={() => setOnlyBean((v) => !v)} className="mt-2 h-11 px-1 text-sm text-sub underline decoration-white/30 underline-offset-4">
              {filteredByBean ? `当前仅显示“${groupName}”，点击查看全部${groupWord}` : `当前显示全部${groupWord}，点击仅查看“${groupName}”`}
            </button>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-3.5 lg:flex-1">
          <AnimatePresence initial={false}>
            {quick && (
              <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.4, ease: EASE }} className="overflow-hidden">
                <div className="glass flex flex-col gap-2.5 rounded-[22px] p-3">
                  <label htmlFor="quick" className="text-sm font-semibold">
                    输入一句描述，由 AI 填写参数
                  </label>
                  <div className="relative overflow-hidden rounded-2xl border border-white/20 bg-white/[.06]">
                    <textarea id="quick" value={quickText} disabled={thinking} placeholder={QUICK_EXAMPLE[method]} onChange={(e) => setQuickText(e.target.value)} className="block h-20 w-full resize-none border-0 bg-transparent p-3 text-base outline-none placeholder:text-[#a79fb3]" />
                    {thinking && <span aria-hidden="true" className="absolute inset-x-0 h-[3px] bg-accent shadow-[0_0_20px_6px_rgba(255,138,101,.7)] [animation:scan_.9s_ease-in-out_infinite_alternate]" />}
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => setQuick(false)} disabled={thinking} className="btn-ghost h-11 flex-1 !rounded-2xl text-[15px]">
                      收起
                    </button>
                    <button onClick={runQuick} disabled={thinking || quickText.trim().length < 4} className="btn-accent h-11 flex-[2] !rounded-2xl text-[15px]">
                      {thinking ? '正在识别…' : '填入参数'}
                    </button>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
          {!quick && (
            <button onClick={() => setQuick(true)} className="hidden h-11 self-start px-1 text-sm text-sub underline decoration-white/30 underline-offset-4 lg:block">
              使用 AI 快速填写
            </button>
          )}

          <div className={isFruit ? 'grid grid-cols-2 gap-2.5 lg:gap-3' : ''}>
            {isFruit && <NameCard id="fruit" label="水果 / 果汁" value={fruit} placeholder="例如：橙汁" options={otherFruits} compact onChange={setFruit} />}
            <NameCard id="bean" label="咖啡豆" value={bean} placeholder={isFruit ? '咖啡豆名称' : '填写咖啡豆名称'} options={otherBeans} compact={isFruit} onChange={setBean} />
          </div>

          <div className="grid grid-cols-3 gap-2.5 lg:grid-cols-2 lg:gap-3">
            {FIELDS[method].map((f, i) => (
              <motion.div key={`${method}-${f.key}`} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: EASE, delay: i * 0.04 }} className="glass flex flex-col items-center gap-0.5 rounded-[20px] px-2 pb-2 pt-2.5">
                <span className="text-xs text-sub">{f.label}</span>
                <span className="text-2xl font-extrabold tabular-nums lg:text-[28px]">
                  {f.key === 'time_s' && method === 'pourover' ? mmss(values[f.key]) : values[f.key].toFixed(f.digits)}
                  {f.unit && <span className="ml-0.5 text-xs font-medium text-sub">{f.unit}</span>}
                </span>
                <div className="mt-1 flex w-full gap-1.5">
                  <button aria-label={`${f.label}减少`} onClick={() => step(f, -1)} className="h-11 flex-1 rounded-xl bg-white/10 text-[22px] leading-none active:bg-white/20">
                    −
                  </button>
                  <button aria-label={`${f.label}增加`} onClick={() => step(f, 1)} className="h-11 flex-1 rounded-xl bg-white/10 text-[22px] leading-none active:bg-white/20">
                    +
                  </button>
                </div>
              </motion.div>
            ))}
          </div>

          <div className="glass rounded-[22px] p-3">
            <div className="relative flex h-11 rounded-xl bg-black/30 p-[3px]">
              <motion.div className="absolute bottom-[3px] left-[3px] top-[3px] w-[calc((100%-6px)/5)] rounded-[9px] bg-accent" animate={{ x: `${(taste + 2) * 100}%` }} transition={{ duration: 0.4, ease: EASE }} />
              {TASTES[method].map((label, i) => (
                <button key={label} aria-pressed={taste === i - 2} onClick={() => setTaste(i - 2)} className={`relative flex-1 text-[13px] font-bold transition-colors duration-300 ${taste === i - 2 ? 'text-accent-ink' : 'text-sub'}`}>
                  {label}
                </button>
              ))}
            </div>
            <p className="mt-2.5 text-[13px] leading-relaxed text-[#F0B8A6]">{hintFor(method, taste, values)}</p>
          </div>

          <label htmlFor="shot-note" className="sr-only">
            备注
          </label>
          <input id="shot-note" className="field" value={note} placeholder="备注（可选）" onChange={(e) => setNote(e.target.value)} />

          {error && (
            <p role="alert" className="text-sm text-accent">
              {error}
            </p>
          )}
          {editingShot && <p className="text-sm text-[#F0B8A6]">正在编辑 {formatDate(editingShot.created_at)} 的记录</p>}
          <div className="flex gap-2.5">
            {editingShot && (
              <button onClick={cancelEdit} disabled={saving} className="btn-ghost h-[58px] flex-1 text-base">
                取消
              </button>
            )}
            <button onClick={save} disabled={saving || !shots} className="btn-accent h-[58px] flex-[2] text-lg">
              {saving ? '保存中…' : editingShot ? '保存修改' : '保存记录'}
            </button>
          </div>
        </div>
      </div>

      {history.length > 0 && (
        <section className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-extrabold">{METHOD_LABEL[method]}记录</h2>
            <button onClick={() => api.exportCsv().catch((e: Error) => setError(e.message))} className="h-11 px-1 text-sm text-sub underline decoration-white/30 underline-offset-4 lg:hidden">
              导出 CSV
            </button>
          </div>
          <div className="grid gap-2.5 lg:grid-cols-2">
            {history.map((s) => {
              const idx = ofMethod.indexOf(s);
              const diff = diffOf(method, ofMethod[idx - 1], s);
              const parts = FIELDS[method]
                // An ingredient that was left at zero is not part of that fruit coffee.
                .filter((f) => f.key !== 'score' && s[f.key] !== null && !(isFruit && s[f.key] === 0))
                .map((f) => (f.key === 'time_s' && method === 'pourover' ? mmss(s[f.key] as number) : `${f.short ? `${f.short} ` : ''}${Number((s[f.key] as number).toFixed(f.digits))}${f.unit}`));
              return (
                <motion.div key={s.id} layout initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: EASE }} className={`glass flex items-center gap-3 rounded-[22px] p-3.5 ${editingId === s.id ? '!border-accent' : ''}`}>
                  <span className="w-10 shrink-0 text-center text-[32px] font-extrabold leading-none tabular-nums">{s.score ?? '–'}</span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[15px] font-semibold">
                      {isFruit ? [s.fruit || '未填写水果', s.bean].filter(Boolean).join(' · ') : s.bean || '未填写咖啡豆'}
                      <span className="ml-2 text-xs font-normal text-sub">
                        {formatDate(s.created_at)}
                        {s.taste !== null && ` · ${TASTES[method][s.taste + 2]}`}
                      </span>
                    </div>
                    <div className={`mt-0.5 text-[13px] text-sub ${isFruit ? "" : "truncate"}`}>{parts.join(' · ')}</div>
                    {diff.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {diff.map((d) => (
                          <span key={d} className="rounded-lg bg-accent/[.16] px-2 py-0.5 text-xs text-[#F0B8A6]">
                            {d}
                          </span>
                        ))}
                      </div>
                    )}
                    {s.note && <div className="mt-1 text-[13px] text-sub">{s.note}</div>}
                  </div>
                  <div className="flex shrink-0 flex-col">
                    <button onClick={() => startEdit(s)} className="h-11 px-2 text-sm text-sub">
                      编辑
                    </button>
                    <button onClick={() => remove(s.id)} onBlur={() => setConfirmId(null)} className="h-11 px-2 text-sm text-sub">
                      {confirmId === s.id ? '确认删除' : '删除'}
                    </button>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </section>
      )}

      <AnimatePresence>
        {toast && (
          <motion.div role="status" initial={{ opacity: 0, y: -16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -16 }} transition={{ duration: 0.4, ease: EASE }} className="fixed left-1/2 top-4 z-50 -translate-x-1/2 rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-bg">
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
