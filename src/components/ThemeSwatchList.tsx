import React from 'react';
import { THEME_LIST, useTheme, type AppThemeId } from '../theme/ThemeContext';
import { useI18n } from '../i18n/I18nContext';

interface ThemeSwatchListProps {
  layout?: 'list' | 'grid';
  onPicked?: (id: AppThemeId) => void;
}

export const ThemeSwatchList: React.FC<ThemeSwatchListProps> = ({
  layout = 'list',
  onPicked,
}) => {
  const { theme, setTheme } = useTheme();
  const { t } = useI18n();

  return (
    <div className={layout === 'grid' ? 'theme-grid-modal' : undefined} style={layout === 'list' ? { display: 'flex', flexDirection: 'column', gap: 5 } : undefined}>
      {THEME_LIST.map((item) => {
        const active = theme === item.id;
        const meta = t.themes[item.id];
        const swatchExtra =
          item.id === 'grid_zine'
            ? 'swatch-grid'
            : item.id === 'cream_diary'
              ? 'swatch-cream'
              : item.id === 'marshmallow'
                ? 'swatch-marshmallow'
                : '';

        return (
          <button
            key={item.id}
            type="button"
            className={`theme-option-btn ${active ? 'active' : ''}`}
            aria-pressed={active}
            onClick={() => {
              setTheme(item.id);
              onPicked?.(item.id);
            }}
          >
            <span
              className={`theme-swatch-card ${swatchExtra}`}
              style={{
                backgroundColor: item.previewBg,
                borderColor: item.previewBorder,
              }}
              aria-hidden="true"
            >
              <span className="theme-swatch-dot" style={{ background: item.previewAccent }} />
              <span className="theme-swatch-dot" style={{ background: item.previewInk }} />
            </span>
            <span className="theme-option-text">
              <span className="theme-option-name">{meta.name}</span>
              <span className="theme-option-desc">{meta.desc}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
};
