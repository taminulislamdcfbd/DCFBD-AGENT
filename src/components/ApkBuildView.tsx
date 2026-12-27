import React from 'react';
import { CheckCircle2, Download, Smartphone } from 'lucide-react';
import { APP_ICON_LARGE_URL, APP_ICON_URL } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

export function ApkBuildView() {
  return (
    <div className="space-y-6 max-w-4xl mx-auto pb-8">
      {/* Hero Identity Card with the uploaded custom app icon */}
      <div
        className="rounded-3xl border p-6 flex flex-col sm:flex-row items-center gap-6"
        style={{
          backgroundColor: 'var(--nx-panel)',
          borderColor: 'var(--nx-border)',
          backgroundImage: 'radial-gradient(circle at 20% 20%, rgba(225, 29, 72, 0.14), transparent 55%)',
        }}
      >
        <div
          className="w-28 h-28 sm:w-32 sm:h-32 rounded-[28px] overflow-hidden border shrink-0 shadow-2xl"
          style={{ borderColor: 'rgba(225, 29, 72, 0.45)' }}
        >
          <img src={APP_ICON_LARGE_URL} alt="NEXUS AI Android App Icon" className="w-full h-full object-cover" />
        </div>
        <div className="text-center sm:text-left space-y-2 min-w-0">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">NEXUS AI Android App</h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            Your uploaded emblem is configured across the PWA manifest, iOS home screen icon, and automated GitHub Actions Android APK builder.
          </p>
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5 pt-2">
            <PWAInstallButton />
            <a
              href="/api/repo/download"
              download="NEXUS-AI.zip"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border text-xs font-medium text-slate-200 hover:bg-white/5"
              style={{ borderColor: 'var(--nx-border)' }}
            >
              <Download className="w-3.5 h-3.5" />
              Download CLI ZIP
            </a>
          </div>
        </div>
      </div>

      {/* Icon Preview Strip */}
      <div className="rounded-2xl border p-5 space-y-3" style={{ backgroundColor: 'var(--nx-panel)', borderColor: 'var(--nx-border)' }}>
        <h2 className="text-sm font-semibold text-white">Configured App Icon Sizes</h2>
        <div className="flex flex-wrap items-end gap-6">
          <div className="text-center space-y-1.5">
            <img src={APP_ICON_LARGE_URL} alt="512x512 icon" className="w-16 h-16 rounded-2xl object-cover border border-white/10" />
            <div className="text-[11px] font-mono text-slate-400">512px Play/PWA</div>
          </div>
          <div className="text-center space-y-1.5">
            <img src="/pwa-maskable-512x512.png" alt="Maskable circle icon" className="w-16 h-16 rounded-full object-cover border border-white/10" />
            <div className="text-[11px] font-mono text-slate-400">Maskable Round</div>
          </div>
          <div className="text-center space-y-1.5">
            <img src={APP_ICON_URL} alt="192x192 icon" className="w-12 h-12 rounded-xl object-cover border border-white/10" />
            <div className="text-[11px] font-mono text-slate-400">192px Launcher</div>
          </div>
          <div className="text-center space-y-1.5">
            <img src="/apple-touch-icon.png" alt="Apple touch icon" className="w-11 h-11 rounded-[10px] object-cover border border-white/10" />
            <div className="text-[11px] font-mono text-slate-400">180px iOS</div>
          </div>
        </div>
      </div>

      {/* GitHub Actions Automated APK Steps */}
      <div className="rounded-2xl border p-5 space-y-4" style={{ backgroundColor: 'var(--nx-panel)', borderColor: 'var(--nx-border)' }}>
        <div className="flex items-center gap-2">
          <Smartphone className="w-4 h-4" style={{ color: 'var(--nx-accent)' }} />
          <h2 className="text-base font-semibold text-white">How to Build Your APK on GitHub</h2>
        </div>
        <ol className="space-y-3 text-sm text-slate-300 leading-relaxed">
          <li className="flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-1" />
            <span>Push this repository to GitHub using the GitHub button in chat. It already includes <code className="font-mono text-xs text-rose-300">.github/workflows/build-apk.yml</code>, <code className="font-mono text-xs text-rose-300">capacitor.config.json</code>, and <code className="font-mono text-xs text-rose-300">resources/icon.png</code>.</span>
          </li>
          <li className="flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-1" />
            <span>Open your GitHub repository → tap the <strong>Actions</strong> tab → select <strong>Build Android APK</strong>. It runs automatically on push (or tap <strong>Run workflow</strong>).</span>
          </li>
          <li className="flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-1" />
            <span>When the green checkmark finishes, scroll down to <strong>Artifacts</strong> and download <strong>NEXUS-AI-Android-APK</strong> (contains <code className="font-mono text-xs text-slate-200">app-debug.apk</code>).</span>
          </li>
        </ol>
      </div>

      {/* Local Capacitor Command Reference */}
      <div className="rounded-2xl border p-5 space-y-2" style={{ backgroundColor: 'var(--nx-panel)', borderColor: 'var(--nx-border)' }}>
        <h2 className="text-sm font-semibold text-white">Build Manually (If Using Local Android Studio)</h2>
        <pre className="rounded-xl border p-3.5 text-xs font-mono text-slate-200 overflow-x-auto" style={{ backgroundColor: 'var(--nx-bg)', borderColor: 'var(--nx-border)' }}>
{`npm install --legacy-peer-deps
npm run build
npm install --no-save @capacitor/core @capacitor/cli @capacitor/android
npx cap add android && npx cap sync android
cd android && ./gradlew assembleDebug`}
        </pre>
      </div>
    </div>
  );
}
