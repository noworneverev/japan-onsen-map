import React, { useRef, useState } from 'react';
import {
  Cloud,
  CloudOff,
  Download,
  LogOut,
  MapPin,
  Settings,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import type { CheckInRecord, OnsenSpot, UserProfile } from '../types/onsen';
import {
  clearRuntimeFirebaseConfig,
  getFirebaseConfig,
  saveRuntimeFirebaseConfig,
  type FirebaseConfigShape,
} from '../services/firebase';
import {
  generateSpotsGpx,
  generateSpotsKml,
  parseBackupJson,
  type ParsedBackupPayload,
} from '../utils/exportFormats';
import { formatLocalDate } from '../utils/url';
import { LOCALE_OPTIONS } from '../i18n/messages';
import { useI18n } from '../i18n/I18nContext';
import { ThemeSwatchList } from './ThemeSwatchList';

interface AccountModalProps {
  user: UserProfile | null;
  checkIns: CheckInRecord[];
  bookmarks: string[];
  bookmarkedSpots: OnsenSpot[];
  firebaseReady: boolean;
  firebaseProjectId: string | null;
  authError: string | null;
  canInstallPwa: boolean;
  onInstallPwa: () => void;
  onGoogleSignIn: () => Promise<void>;
  onDemoSignIn: (name: string) => void;
  onSignOut: () => Promise<void>;
  onImportBackup: (payload: ParsedBackupPayload) => Promise<{ addedChecks: number; addedMarks: number }>;
  onConfigSaved: () => void;
  onClose: () => void;
}

function downloadBlob(content: string, mime: string, filename: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const AccountModal: React.FC<AccountModalProps> = ({
  user,
  checkIns,
  bookmarks,
  bookmarkedSpots,
  firebaseReady,
  firebaseProjectId,
  authError,
  canInstallPwa,
  onInstallPwa,
  onGoogleSignIn,
  onDemoSignIn,
  onSignOut,
  onImportBackup,
  onConfigSaved,
  onClose,
}) => {
  const { t, locale, setLocale } = useI18n();
  const existingCfg = getFirebaseConfig();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [showConfigForm, setShowConfigForm] = useState(false);
  const [demoName, setDemoName] = useState('');
  const [rawJson, setRawJson] = useState('');
  const [cfgError, setCfgError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [importPending, setImportPending] = useState<{
    payload: ParsedBackupPayload;
    newChecks: number;
    newMarks: number;
  } | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  const handleSaveConfig = () => {
    setCfgError(null);
    try {
      const cleaned = rawJson
        .replace(/const\s+\w+\s*=\s*/, '')
        .replace(/;\s*$/, '')
        .replace(/([{,]\s*)([a-zA-Z0-9_]+)\s*:/g, '$1"$2":')
        .replace(/'/g, '"')
        .replace(/,\s*}/g, '}');
      const parsed = JSON.parse(cleaned) as Partial<FirebaseConfigShape>;
      if (!parsed.apiKey || !parsed.authDomain || !parsed.projectId || !parsed.appId) {
        setCfgError(t.cfgMissingError);
        return;
      }
      saveRuntimeFirebaseConfig(parsed as FirebaseConfigShape);
      onConfigSaved();
    } catch {
      setCfgError(t.cfgParseError);
    }
  };

  const handleExportJsonBackup = () => {
    downloadBlob(
      JSON.stringify({ exportedAt: new Date().toISOString(), checkIns, bookmarks }, null, 2),
      'application/json',
      `yucho-backup-${formatLocalDate()}.json`
    );
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setImportError(null);
    setImportPending(null);
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const payload = parseBackupJson(text);
      const existingCheckIds = new Set(checkIns.map((c) => c.id));
      const existingMarkIds = new Set(bookmarks);
      const newChecks = payload.checkIns.filter((c) => !existingCheckIds.has(c.id)).length;
      const newMarks = payload.bookmarks.filter((id) => !existingMarkIds.has(id)).length;
      setImportPending({ payload, newChecks, newMarks });
    } catch {
      setImportError(t.importErrorMsg);
    }
  };

  const handleConfirmImport = async () => {
    if (!importPending || importing) return;
    setImporting(true);
    try {
      await onImportBackup(importPending.payload);
      setImportPending(null);
    } finally {
      setImporting(false);
    }
  };

  const handleExportGpx = () => {
    if (bookmarkedSpots.length === 0) return;
    downloadBlob(
      generateSpotsGpx(bookmarkedSpots, 'YUCHŌ Saved Japan Onsen'),
      'application/gpx+xml',
      `yucho-saved-onsen-${formatLocalDate()}.gpx`
    );
  };

  const handleExportKml = () => {
    if (bookmarkedSpots.length === 0) return;
    downloadBlob(
      generateSpotsKml(bookmarkedSpots, 'YUCHŌ Saved Japan Onsen'),
      'application/vnd.google-earth.kml+xml',
      `yucho-saved-onsen-${formatLocalDate()}.kml`
    );
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-box"
        role="dialog"
        aria-modal="true"
        style={{ maxWidth: 460 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <h2>{t.accountModalTitle}</h2>
          <button type="button" className="icon-ghost-btn" onClick={onClose} aria-label={t.closeLabel}>
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          {/* Language Switcher */}
          <div className="field-group">
            <label className="field-label">{t.languageLabel}</label>
            <div className="seg-group">
              {LOCALE_OPTIONS.map((opt) => (
                <button
                  key={opt.code}
                  type="button"
                  className={`seg-item ${locale === opt.code ? 'active' : ''}`}
                  onClick={() => setLocale(opt.code)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* UI Theme Switcher */}
          <div className="field-group">
            <label className="field-label">{t.themeLabel}</label>
            <ThemeSwatchList layout="grid" />
          </div>

          {/* Firebase Status */}
          <div
            style={{
              padding: '10px 12px',
              borderRadius: 'var(--r-xs)',
              background: 'var(--bg-subtle)',
              border: '1px solid var(--line-1)',
              display: 'flex',
              alignItems: 'center',
              gap: 10,
            }}
          >
            {firebaseReady ? <Cloud size={17} /> : <CloudOff size={17} color="var(--ink-3)" />}
            <div style={{ fontSize: 12.5 }}>
              <strong>
                {firebaseReady ? t.firebaseConnected(firebaseProjectId || '') : t.localModeTitle}
              </strong>
              <div style={{ color: 'var(--ink-3)', marginTop: 2 }}>
                {firebaseReady ? t.firebaseConnectedSub : t.localModeSub}
              </div>
            </div>
          </div>

          {authError && (
            <div className="form-inline-error" role="alert">
              {authError}
            </div>
          )}

          {user ? (
            <div
              style={{
                padding: 12,
                border: '1px solid var(--line-1)',
                borderRadius: 'var(--r-xs)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div className="holder-avatar" style={{ width: 38, height: 38, fontSize: 15 }}>
                  {user.photoURL ? (
                    <img src={user.photoURL} alt={user.displayName} />
                  ) : (
                    <span>{user.displayName.slice(0, 1)}</span>
                  )}
                </div>
                <div>
                  <div style={{ fontWeight: 600 }}>{user.displayName}</div>
                  <div style={{ fontSize: 11.5, color: 'var(--ink-3)' }}>
                    {user.isDemo ? t.localPassportTag : user.email} · {user.passportNumber}
                  </div>
                </div>
              </div>
              <button type="button" className="text-link-btn" onClick={onSignOut}>
                <LogOut size={13} />
                <span>{t.signOutBtn}</span>
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {firebaseReady && (
                <button
                  type="button"
                  className="btn-vermilion"
                  style={{ background: 'var(--ink-1)' }}
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await onGoogleSignIn();
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  <span>{busy ? t.googleSigningIn : t.googleSignInBtn}</span>
                </button>
              )}

              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  className="field-input"
                  value={demoName}
                  onChange={(e) => setDemoName(e.target.value)}
                  placeholder={t.nicknamePlaceholder}
                />
                <button
                  type="button"
                  className="btn-outline"
                  style={{ whiteSpace: 'nowrap', height: 38 }}
                  onClick={() => onDemoSignIn(demoName.trim() || t.guestHolderName)}
                >
                  <UserCheck size={14} />
                  <span>{t.issueLocalPassport}</span>
                </button>
              </div>
            </div>
          )}

          {/* Backup Export & Restore */}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {canInstallPwa && (
              <button
                type="button"
                className="btn-outline"
                style={{ flex: '1 1 100%', height: 36, fontSize: 12.5 }}
                onClick={onInstallPwa}
              >
                <Download size={14} />
                <span>{t.installPwaBtn}</span>
              </button>
            )}
            <button
              type="button"
              className="btn-outline"
              style={{ flex: 1, height: 36, fontSize: 12.5 }}
              onClick={handleExportJsonBackup}
            >
              <Download size={14} />
              <span>{t.exportJsonBtn}</span>
            </button>
            <button
              type="button"
              className="btn-outline"
              style={{ flex: 1, height: 36, fontSize: 12.5 }}
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload size={14} />
              <span>{t.importJsonBtn}</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              style={{ display: 'none' }}
              onChange={handleFileChange}
            />
          </div>

          {importError && (
            <div className="form-inline-error" role="alert">
              {importError}
            </div>
          )}

          {importPending && (
            <div className="import-preview-box">
              <div style={{ fontSize: 12.5, color: 'var(--ink-1)' }}>
                {t.importPreviewMsg(importPending.newChecks, importPending.newMarks)}
              </div>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 8 }}>
                <button
                  type="button"
                  className="text-link-btn"
                  onClick={() => setImportPending(null)}
                >
                  {t.cancel}
                </button>
                <button
                  type="button"
                  className="btn-vermilion"
                  style={{ height: 32, fontSize: 12 }}
                  disabled={importing}
                  onClick={handleConfirmImport}
                >
                  {t.importConfirmBtn}
                </button>
              </div>
            </div>
          )}

          {/* Export Saved List to GPX / KML for YAMAP / Organic Maps / Google My Maps */}
          <div style={{ borderTop: '1px solid var(--line-1)', paddingTop: 12 }}>
            <p className="pop-section-label" style={{ marginBottom: 7 }}>
              {t.savedExportHeading}
            </p>
            {bookmarkedSpots.length === 0 ? (
              <p style={{ margin: 0, fontSize: 12, color: 'var(--ink-3)' }}>{t.savedExportEmpty}</p>
            ) : (
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="btn-outline"
                  style={{ flex: 1, height: 35, fontSize: 12 }}
                  onClick={handleExportGpx}
                >
                  <MapPin size={13.5} />
                  <span>
                    {t.exportGpxBtn} ({bookmarkedSpots.length})
                  </span>
                </button>
                <button
                  type="button"
                  className="btn-outline"
                  style={{ flex: 1, height: 35, fontSize: 12 }}
                  onClick={handleExportKml}
                >
                  <MapPin size={13.5} />
                  <span>
                    {t.exportKmlBtn} ({bookmarkedSpots.length})
                  </span>
                </button>
              </div>
            )}
          </div>

          {/* Custom Firebase Config */}
          <div style={{ borderTop: '1px solid var(--line-1)', paddingTop: 12 }}>
            <button
              type="button"
              className="text-link-btn"
              style={{ width: '100%', justifyContent: 'space-between', padding: '8px 10px' }}
              onClick={() => setShowConfigForm((v) => !v)}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Settings size={13.5} />
                <span>{t.connectFirebaseBtn}</span>
              </span>
              <span style={{ color: 'var(--ink-3)' }}>
                {showConfigForm ? t.collapseText : t.expandText}
              </span>
            </button>

            {showConfigForm && (
              <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <p style={{ margin: 0, fontSize: 12, color: 'var(--ink-2)', lineHeight: 1.55 }}>
                  {t.firebaseHelpText}
                </p>
                <textarea
                  className="field-textarea"
                  rows={5}
                  style={{ fontFamily: 'monospace', fontSize: 11.5 }}
                  placeholder={`{\n  "apiKey": "AIza...",\n  "authDomain": "your-app.firebaseapp.com",\n  "projectId": "your-app",\n  "appId": "1:...:web:..."\n}`}
                  value={rawJson}
                  onChange={(e) => setRawJson(e.target.value)}
                />
                {cfgError && <div style={{ fontSize: 12, color: 'var(--accent)' }}>{cfgError}</div>}
                <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                  {existingCfg && (
                    <button
                      type="button"
                      className="text-link-btn"
                      onClick={() => {
                        clearRuntimeFirebaseConfig();
                        onConfigSaved();
                      }}
                    >
                      {t.clearConfigBtn}
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn-vermilion"
                    style={{ height: 34, fontSize: 12.5 }}
                    onClick={handleSaveConfig}
                  >
                    {t.saveConfigBtn}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
