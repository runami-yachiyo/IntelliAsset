import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { api, tokenKey, clearSession, type Account } from './api';
import { translations } from './translations';
const LangContext = createContext({
  lang: 'th' as 'th' | 'en',
  toggle: () => {},
  t: (text: string) => text,
});
export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<'th' | 'en'>(() =>
    localStorage.getItem('intelliasset.language') === 'en' ? 'en' : 'th',
  );
  useEffect(() => {
    localStorage.setItem('intelliasset.language', lang);
    document.documentElement.lang = lang;
  }, [lang]);
  return (
    <LangContext.Provider
      value={{
        lang,
        toggle: () => setLang((l) => (l === 'th' ? 'en' : 'th')),
        t: (text) => (lang === 'th' ? translations[text] || text : text),
      }}
    >
      {children}
    </LangContext.Provider>
  );
}
export const useLanguage = () => useContext(LangContext);
type Auth = {
  user: Account | null;
  ready: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
};
const AuthContext = createContext<Auth>({
  user: null,
  ready: false,
  login: async () => {},
  logout: async () => {},
});
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Account | null>(null),
    [ready, setReady] = useState(false);
  useEffect(() => {
    let live = true;
    const expire = () => setUser(null);
    window.addEventListener('sessionexpired', expire);
    const bootToken = sessionStorage.getItem(tokenKey);
    if (!bootToken) setReady(true);
    else
      void api
        .get<{ user: Account }>('/auth/me')
        .then((r) => {
          if (live && sessionStorage.getItem(tokenKey) === bootToken) setUser(r.data.user);
        })
        .catch(() => {})
        .finally(() => {
          if (live) setReady(true);
        });
    return () => {
      live = false;
      window.removeEventListener('sessionexpired', expire);
    };
  }, []);
  const login = async (email: string, password: string) => {
    const r = await api.post<{ token: string; user: Account }>('/auth/login', { email, password });
    sessionStorage.setItem(tokenKey, r.data.token);
    sessionStorage.setItem('intelliasset.user', JSON.stringify(r.data.user));
    setUser(r.data.user);
  };
  const logout = async () => {
    await api.post('/auth/logout');
    clearSession();
    setUser(null);
  };
  return (
    <AuthContext.Provider value={{ user, ready, login, logout }}>{children}</AuthContext.Provider>
  );
}
export const useAuth = () => useContext(AuthContext);
type AudioState = {
  enabled: boolean;
  playing: boolean;
  volume: number;
  toggle: () => void;
  setVolume: (n: number) => void;
};
const AudioContext = createContext<AudioState>({
  enabled: false,
  playing: false,
  volume: 0.18,
  toggle: () => {},
  setVolume: () => {},
});
export function AudioProvider({ children }: { children: ReactNode }) {
  const music = useRef<HTMLAudioElement>(null),
    click = useRef<HTMLAudioElement>(null),
    lastSaved = useRef(0);
  const [enabled, setEnabled] = useState(
      () => localStorage.getItem('intelliasset.musicEnabled') === 'true',
    ),
    [playing, setPlaying] = useState(false);
  const [volume, setVolume] = useState(() => {
    const value = localStorage.getItem('intelliasset.musicVolume');
    return value !== null && Number.isFinite(Number(value))
      ? Math.max(0, Math.min(1, Number(value)))
      : 0.18;
  });
  useEffect(() => {
    if (music.current) music.current.volume = volume;
    localStorage.setItem('intelliasset.musicVolume', String(volume));
  }, [volume]);
  useEffect(() => {
    localStorage.setItem('intelliasset.musicEnabled', String(enabled));
    if (enabled) void music.current?.play().catch(() => {});
    else music.current?.pause();
  }, [enabled]);
  useEffect(() => {
    const effect = (e: MouseEvent) => {
      if (
        !(e.target instanceof Element) ||
        !e.target.closest('button,a') ||
        e.target.closest(':disabled')
      )
        return;
      const sound = click.current;
      if (sound) {
        sound.volume = 0.35;
        sound.currentTime = 0;
        void sound.play().catch(() => {});
      }
      if (enabled && music.current?.paused) void music.current.play().catch(() => {});
    };
    document.addEventListener('click', effect, true);
    return () => document.removeEventListener('click', effect, true);
  }, [enabled]);
  return (
    <AudioContext.Provider
      value={{ enabled, playing, volume, toggle: () => setEnabled((v) => !v), setVolume }}
    >
      <audio
        ref={music}
        src="/assets/audio/just-a-dream.mp3"
        loop
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onLoadedMetadata={() => {
          const value = Number(sessionStorage.getItem('intelliasset.justADream.position'));
          if (music.current && value > 0 && value < music.current.duration)
            music.current.currentTime = value;
        }}
        onTimeUpdate={() => {
          if (music.current && Date.now() - lastSaved.current > 1000) {
            lastSaved.current = Date.now();
            sessionStorage.setItem(
              'intelliasset.justADream.position',
              String(music.current.currentTime),
            );
          }
        }}
      />
      <audio ref={click} src="/assets/audio/click.wav" preload="auto" />
      {children}
    </AudioContext.Provider>
  );
}
export function MusicControls() {
  const a = useContext(AudioContext),
    { t } = useLanguage();
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        className="icon-button"
        aria-label={t(a.playing ? 'Turn music off' : 'Turn music on')}
        aria-pressed={a.playing}
        onClick={a.toggle}
      >
        {a.playing ? '♪' : '♫'}
      </button>
      <label className="flex items-center gap-2 text-xs text-slate-500">
        <span className="sr-only">{t('Music volume')}</span>
        <input
          aria-label={t('Music volume')}
          className="w-16 accent-[#2563a6] sm:w-20"
          type="range"
          min="0"
          max="100"
          value={Math.round(a.volume * 100)}
          onChange={(e) => a.setVolume(Number(e.target.value) / 100)}
        />
        <output className="hidden w-8 sm:inline">{Math.round(a.volume * 100)}%</output>
      </label>
    </div>
  );
}
