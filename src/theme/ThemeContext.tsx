import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';

export type AppThemeId = 'washi' | 'cream_diary' | 'marshmallow' | 'grid_zine';

export interface ThemeMeta {
  id: AppThemeId;
  themeColor: string;
  previewBg: string;
  previewSurface: string;
  previewAccent: string;
  previewInk: string;
  previewBorder: string;
  passportCover: string;
  passportPaper: string;
  passportFoil: string;
}

export const THEME_LIST: ThemeMeta[] = [
  {
    id: 'washi',
    themeColor: '#1E2F40',
    previewBg: '#F6F5F1',
    previewSurface: '#FFFFFF',
    previewAccent: '#B83B28',
    previewInk: '#1C1B19',
    previewBorder: '#D2CEC4',
    passportCover: '#1E2F40',
    passportPaper: '#FAF8F2',
    passportFoil: '#C9A96E',
  },
  {
    id: 'cream_diary',
    themeColor: '#FAF1DC',
    previewBg: '#FAF1DC',
    previewSurface: '#FFFDF5',
    previewAccent: '#DE6453',
    previewInk: '#4A3426',
    previewBorder: '#DFC79F',
    passportCover: '#7B5038',
    passportPaper: '#FFFBF0',
    passportFoil: '#F3D8A8',
  },
  {
    id: 'marshmallow',
    themeColor: '#FDF4F8',
    previewBg: '#FDF4F8',
    previewSurface: '#FFFFFF',
    previewAccent: '#E26F97',
    previewInk: '#43364B',
    previewBorder: '#ECCEE0',
    passportCover: '#9378AA',
    passportPaper: '#FFF9FC',
    passportFoil: '#FCE6F0',
  },
  {
    id: 'grid_zine',
    themeColor: '#F3F6F9',
    previewBg: '#F3F6F9',
    previewSurface: '#FFFFFF',
    previewAccent: '#C84432',
    previewInk: '#1B2634',
    previewBorder: '#B8C6D4',
    passportCover: '#1F3042',
    passportPaper: '#FAFBFD',
    passportFoil: '#D8E3EE',
  },
];

export const THEME_MAP: Record<AppThemeId, ThemeMeta> = THEME_LIST.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<AppThemeId, ThemeMeta>
);

const LS_THEME_KEY = 'yucho_theme_v1';
const VALID_THEMES = new Set<string>(THEME_LIST.map((t) => t.id));

function detectInitialTheme(): AppThemeId {
  try {
    const urlTheme = new URLSearchParams(window.location.search).get('theme');
    if (urlTheme && VALID_THEMES.has(urlTheme)) return urlTheme as AppThemeId;
  } catch {
    // Ignore URL errors
  }
  try {
    const saved = localStorage.getItem(LS_THEME_KEY);
    if (saved && VALID_THEMES.has(saved)) return saved as AppThemeId;
  } catch {
    // Ignore storage errors
  }
  return 'washi';
}

interface ThemeContextValue {
  theme: AppThemeId;
  themeMeta: ThemeMeta;
  setTheme: (next: AppThemeId) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setThemeState] = useState<AppThemeId>(detectInitialTheme);

  const setTheme = (next: AppThemeId) => {
    setThemeState(next);
    try {
      localStorage.setItem(LS_THEME_KEY, next);
    } catch {
      // Ignore storage errors
    }
  };

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    const meta = THEME_MAP[theme];
    const themeColorEl = document.querySelector('meta[name="theme-color"]');
    if (themeColorEl) themeColorEl.setAttribute('content', meta.themeColor);
  }, [theme]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      themeMeta: THEME_MAP[theme],
      setTheme,
    }),
    [theme]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider');
  return ctx;
}
