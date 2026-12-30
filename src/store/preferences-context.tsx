import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useColorScheme } from 'react-native';
import {
  formatCurrency,
  isCurrencyCode,
  type CurrencyCode,
} from './currency';

export type ThemePreference =
  | 'system'
  | 'light'
  | 'dark'
  | 'terracotta'
  | 'ocean'
  | 'midnight'
  | 'blossom';

export type ThemeOption = {
  value: ThemePreference;
  label: string;
  swatch: string;
};

export const THEME_OPTIONS: ThemeOption[] = [
  { value: 'system', label: 'System', swatch: '#8E9389' },
  { value: 'light', label: 'Light', swatch: '#3D5946' },
  { value: 'dark', label: 'Dark', swatch: '#1E231E' },
  { value: 'terracotta', label: 'Terracotta', swatch: '#B85D3B' },
  { value: 'ocean', label: 'Ocean', swatch: '#2E6278' },
  { value: 'midnight', label: 'Midnight', swatch: '#192231' },
  { value: 'blossom', label: 'Blossom', swatch: '#9E4B63' },
];

export type ColorPalette = {
  ink: string;
  muted: string;
  paper: string;
  white: string;
  green: string;
  paleGreen: string;
  line: string;
  orange: string;
  danger: string;
  dangerBg: string;
  dangerBorder: string;
  surfaceTint: string;
  skeletonBase: string;
  skeletonHighlight: string;
  isDark: boolean;
};

export const lightPalette: ColorPalette = {
  ink: '#20231F',
  muted: '#6E7269',
  paper: '#F8F7F2',
  white: '#FFFFFF',
  green: '#3D5946',
  paleGreen: '#E8ECE5',
  line: '#E6E4DC',
  orange: '#D98758',
  danger: '#A84032',
  dangerBg: '#FFF0E8',
  dangerBorder: '#F3D2C1',
  surfaceTint: 'rgba(255, 255, 255, 0.94)',
  skeletonBase: '#E5E7E1',
  skeletonHighlight: '#F1F2EE',
  isDark: false,
};

export const darkPalette: ColorPalette = {
  ink: '#F2F3EE',
  muted: '#A3A89D',
  paper: '#141714',
  white: '#1E231E',
  green: '#7EA98B',
  paleGreen: '#263128',
  line: '#313831',
  orange: '#E59A6C',
  danger: '#F28B7D',
  dangerBg: '#36211E',
  dangerBorder: '#5C342E',
  surfaceTint: 'rgba(30, 35, 30, 0.92)',
  skeletonBase: '#252B25',
  skeletonHighlight: '#323A32',
  isDark: true,
};

export const terracottaPalette: ColorPalette = {
  ink: '#2C211B',
  muted: '#7A6558',
  paper: '#FBF5EE',
  white: '#FFFFFF',
  green: '#B85D3B',
  paleGreen: '#F4E3D6',
  line: '#E8D9CC',
  orange: '#D98A42',
  danger: '#A63329',
  dangerBg: '#FCEBE7',
  dangerBorder: '#F0C5BC',
  surfaceTint: 'rgba(255, 255, 255, 0.94)',
  skeletonBase: '#ECDFD4',
  skeletonHighlight: '#F6EEE7',
  isDark: false,
};

export const oceanPalette: ColorPalette = {
  ink: '#1A2730',
  muted: '#5D717E',
  paper: '#F2F7F9',
  white: '#FFFFFF',
  green: '#2E6278',
  paleGreen: '#DDEAF0',
  line: '#D3E1E8',
  orange: '#CF7E52',
  danger: '#A83F37',
  dangerBg: '#FDEEEB',
  dangerBorder: '#F0C8C2',
  surfaceTint: 'rgba(255, 255, 255, 0.94)',
  skeletonBase: '#DCE6EC',
  skeletonHighlight: '#EAF1F5',
  isDark: false,
};

export const midnightPalette: ColorPalette = {
  ink: '#EDF2F8',
  muted: '#99A8BA',
  paper: '#0F1520',
  white: '#192231',
  green: '#7AB8D4',
  paleGreen: '#223045',
  line: '#2B384E',
  orange: '#E8A568',
  danger: '#F28B82',
  dangerBg: '#362123',
  dangerBorder: '#5C3236',
  surfaceTint: 'rgba(25, 34, 49, 0.92)',
  skeletonBase: '#212C3F',
  skeletonHighlight: '#2C3A52',
  isDark: true,
};

export const blossomPalette: ColorPalette = {
  ink: '#2E2026',
  muted: '#7B636D',
  paper: '#FCF4F6',
  white: '#FFFFFF',
  green: '#9E4B63',
  paleGreen: '#F4DFE6',
  line: '#EBD6DD',
  orange: '#D4845A',
  danger: '#A83440',
  dangerBg: '#FDEBED',
  dangerBorder: '#F1C2C8',
  surfaceTint: 'rgba(255, 255, 255, 0.94)',
  skeletonBase: '#ECDCE2',
  skeletonHighlight: '#F7ECEF',
  isDark: false,
};

const VALID_THEME_PREFS = new Set<ThemePreference>(THEME_OPTIONS.map((t) => t.value));

function isThemePreference(value: unknown): value is ThemePreference {
  return typeof value === 'string' && VALID_THEME_PREFS.has(value as ThemePreference);
}

function resolvePalette(pref: ThemePreference, systemScheme: ReturnType<typeof useColorScheme>): ColorPalette {
  switch (pref) {
    case 'light':
      return lightPalette;
    case 'dark':
      return darkPalette;
    case 'terracotta':
      return terracottaPalette;
    case 'ocean':
      return oceanPalette;
    case 'midnight':
      return midnightPalette;
    case 'blossom':
      return blossomPalette;
    case 'system':
    default:
      return systemScheme === 'dark' ? darkPalette : lightPalette;
  }
}

const PREFS_KEY = 'goodkind.prefs.v1';
const SEARCH_HISTORY_KEY = 'goodkind.search_history.v1';
const MAX_RECENT_SEARCHES = 8;

type PersistedPrefs = {
  currency: CurrencyCode;
  themePreference: ThemePreference;
};

const defaultPrefs: PersistedPrefs = {
  currency: 'USD',
  themePreference: 'system',
};

type PreferencesContextValue = {
  currency: CurrencyCode;
  setCurrency: (code: CurrencyCode) => void;
  formatPrice: (amountUsd: number) => string;
  themePreference: ThemePreference;
  setThemePreference: (pref: ThemePreference) => void;
  colors: ColorPalette;
  isDark: boolean;
};

type SearchHistoryContextValue = {
  recentSearches: string[];
  addRecentSearch: (query: string) => void;
  removeRecentSearch: (query: string) => void;
  clearRecentSearches: () => void;
};

const PreferencesContext = createContext<PreferencesContextValue | null>(null);
const SearchHistoryContext = createContext<SearchHistoryContextValue | null>(null);

function SearchHistoryProvider({ children }: { children: ReactNode }) {
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([
      AsyncStorage.getItem(SEARCH_HISTORY_KEY),
      AsyncStorage.getItem(PREFS_KEY),
    ])
      .then(([rawHistory, rawPrefs]) => {
        if (!active) return;
        const raw = rawHistory ?? (() => {
          if (!rawPrefs) return null;
          try {
            const legacy = JSON.parse(rawPrefs) as { recentSearches?: unknown };
            return Array.isArray(legacy.recentSearches) ? JSON.stringify(legacy.recentSearches) : null;
          } catch {
            return null;
          }
        })();
        if (!raw) return;
        try {
          const parsed: unknown = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            setRecentSearches(
              parsed
                .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
                .slice(0, MAX_RECENT_SEARCHES),
            );
          }
        } catch {
          // Ignore corrupted history.
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!loaded) return;
    AsyncStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(recentSearches)).catch(() => {});
  }, [loaded, recentSearches]);

  const addRecentSearch = useCallback((query: string) => {
    const trimmed = query.trim();
    if (!trimmed) return;
    setRecentSearches((current) => [
      trimmed,
      ...current.filter((item) => item.toLowerCase() !== trimmed.toLowerCase()),
    ].slice(0, MAX_RECENT_SEARCHES));
  }, []);

  const removeRecentSearch = useCallback((query: string) => {
    setRecentSearches((current) => current.filter((item) => item !== query));
  }, []);

  const clearRecentSearches = useCallback(() => {
    setRecentSearches((current) => (current.length ? [] : current));
  }, []);

  const value = useMemo<SearchHistoryContextValue>(
    () => ({ recentSearches, addRecentSearch, removeRecentSearch, clearRecentSearches }),
    [recentSearches, addRecentSearch, removeRecentSearch, clearRecentSearches],
  );

  return (
    <SearchHistoryContext.Provider value={value}>
      {children}
    </SearchHistoryContext.Provider>
  );
}

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const systemScheme = useColorScheme();
  const [prefs, setPrefs] = useState<PersistedPrefs>(defaultPrefs);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(PREFS_KEY)
      .then((raw) => {
        if (!active || !raw) return;
        try {
          const parsed = JSON.parse(raw) as Partial<PersistedPrefs>;
          setPrefs({
            currency: isCurrencyCode(parsed.currency) ? parsed.currency : 'USD',
            themePreference: isThemePreference(parsed.themePreference)
              ? parsed.themePreference
              : 'system',
          });
        } catch {
          // Ignore corrupted preferences and use defaults.
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!loaded) return;
    AsyncStorage.setItem(PREFS_KEY, JSON.stringify(prefs)).catch(() => {});
  }, [loaded, prefs]);

  const setCurrency = useCallback((currency: CurrencyCode) => {
    setPrefs((current) => (current.currency === currency ? current : { ...current, currency }));
  }, []);

  const setThemePreference = useCallback((themePreference: ThemePreference) => {
    setPrefs((current) =>
      current.themePreference === themePreference ? current : { ...current, themePreference },
    );
  }, []);

  const colors = useMemo(
    () => resolvePalette(prefs.themePreference, systemScheme),
    [prefs.themePreference, systemScheme],
  );
  const isDark = colors.isDark;

  const formatPrice = useCallback(
    (amountUsd: number) => formatCurrency(amountUsd, prefs.currency),
    [prefs.currency],
  );

  const value = useMemo<PreferencesContextValue>(
    () => ({
      currency: prefs.currency,
      setCurrency,
      formatPrice,
      themePreference: prefs.themePreference,
      setThemePreference,
      colors,
      isDark,
    }),
    [prefs.currency, prefs.themePreference, setCurrency, formatPrice, setThemePreference, colors, isDark],
  );

  return (
    <PreferencesContext.Provider value={value}>
      <SearchHistoryProvider>{children}</SearchHistoryProvider>
    </PreferencesContext.Provider>
  );
}

export function usePreferences() {
  const context = useContext(PreferencesContext);
  if (!context) {
    return {
      currency: 'USD' as CurrencyCode,
      setCurrency: () => {},
      formatPrice: (amountUsd: number) => formatCurrency(amountUsd, 'USD'),
      themePreference: 'system' as ThemePreference,
      setThemePreference: () => {},
      colors: lightPalette,
      isDark: false,
    };
  }
  return context;
}

export function useSearchHistory() {
  const context = useContext(SearchHistoryContext);
  if (!context) {
    return {
      recentSearches: [] as string[],
      addRecentSearch: () => {},
      removeRecentSearch: () => {},
      clearRecentSearches: () => {},
    };
  }
  return context;
}
