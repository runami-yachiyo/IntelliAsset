import { createContext, useContext, useId, useLayoutEffect, useState, type ReactNode } from 'react';
import { useLanguage } from './providers';
type MotionMode = 'full' | 'system' | 'off';
const MotionContext = createContext<{ mode: MotionMode; setMode: (mode: MotionMode) => void }>({
  mode: 'full',
  setMode: () => {},
});
export function MotionProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<MotionMode>(() => {
    try {
      const saved = localStorage.getItem('intelliasset.motion');
      return saved === 'system' || saved === 'off' ? saved : 'full';
    } catch {
      return 'full';
    }
  });
  useLayoutEffect(() => {
    document.documentElement.dataset.motion = mode;
    try {
      localStorage.setItem('intelliasset.motion', mode);
    } catch {
      /* Preference still works for this session. */
    }
  }, [mode]);
  return <MotionContext.Provider value={{ mode, setMode }}>{children}</MotionContext.Provider>;
}
export function MotionControls() {
  const { mode, setMode } = useContext(MotionContext),
    { t } = useLanguage(),
    id = useId();
  return (
    <section className="panel mt-6">
      <h2 className="text-xl font-semibold">{t('Motion effects')}</h2>
      <p className="mt-2 text-sm text-slate-500">
        {t('Choose animation effects independently of your device settings.')}
      </p>
      <div className="field mt-4 max-w-sm">
        <label htmlFor={id}>{t('Animation preference')}</label>
        <select id={id} value={mode} onChange={(e) => setMode(e.target.value as MotionMode)}>
          <option value="full">{t('Motion on')}</option>
          <option value="system">{t('Follow device settings')}</option>
          <option value="off">{t('Motion off')}</option>
        </select>
      </div>
    </section>
  );
}
