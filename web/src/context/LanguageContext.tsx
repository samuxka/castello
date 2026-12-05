import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from 'react';
import { defaultLanguage, isLanguage, languages, translate, type Language } from '../lib/i18n';
import { supabase } from '../lib/supabase';

const storageKey = 'castello_interface_language';
const LanguageContext = createContext({
  language: defaultLanguage as Language,
  setLanguage: async (_language: Language) => {},
  pending: false,
  error: '',
  t: (message: string, values?: Record<string, string | number>) => translate(defaultLanguage, message, values),
});

export function LanguageProvider({ children, profileId }: { children: ReactNode; profileId?: string }) {
  const parentLanguage = useContext(LanguageContext).language;
  const cacheKey = profileId ? storageKey + ':' + profileId : storageKey;
  const [language, setLanguage] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem(cacheKey);
      if (isLanguage(saved)) return saved;
    } catch {}
    return defaultLanguage;
  });
  const [pending, setPending] = useState(Boolean(profileId && supabase));
  const [error, setError] = useState('');
  useLayoutEffect(() => {
    document.documentElement.lang = language;
    return () => { if (profileId) document.documentElement.lang = parentLanguage; };
  }, [language, parentLanguage, profileId]);
  useEffect(() => {
    if (!profileId || !supabase) return;
    let active = true;
    void supabase.from('user_preferences').select('language').eq('profile_id', profileId).maybeSingle().then(({ data, error }) => {
      if (!active) return;
      if (error) setError('Não foi possível carregar o idioma da conta.');
      else {
        const saved = isLanguage(data?.language) ? data.language : defaultLanguage;
        setLanguage(saved);
        try { localStorage.setItem(cacheKey, saved); } catch {}
      }
      setPending(false);
    });
    return () => { active = false; };
  }, [cacheKey, profileId]);
  const saveLanguage = useCallback(async (next: Language) => {
    setError('');
    if (profileId && supabase) {
      setPending(true);
      try {
        const { error } = await supabase.from('user_preferences').upsert(
          { profile_id: profileId, language: next },
          { onConflict: 'profile_id', defaultToNull: false },
        );
        if (error) throw error;
      } catch {
        setError('Não foi possível guardar o idioma na conta. Tente novamente.');
        return;
      } finally {
        setPending(false);
      }
    }
    setLanguage(next);
    try { localStorage.setItem(cacheKey, next); } catch {}
  }, [cacheKey, profileId]);
  const t = useCallback((message: string, values?: Record<string, string | number>) => translate(language, message, values), [language]);
  const value = useMemo(() => ({ language, setLanguage: saveLanguage, pending, error, t }), [language, saveLanguage, pending, error, t]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export const useLanguage = () => useContext(LanguageContext);

export function LanguageSelect() {
  const { language, setLanguage, pending, error, t } = useLanguage();
  return <>
    <label className="settings-language-select">{t('Idioma da interface')}
      <select value={language} disabled={pending} onChange={event => {
        const next = event.target.value;
        if (isLanguage(next)) void setLanguage(next);
      }}>
        {Object.entries(languages).map(([id, option]) => <option key={id} value={id} lang={id}>{option.name}</option>)}
      </select>
    </label>
    {error && <p role="alert">{t(error)}</p>}
  </>;
}
