import { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Download, Eye, EyeOff, Lock, Upload, CheckCircle2, XCircle } from 'lucide-react';
import { evaluatePasswordStrength, formatBytes } from '../../utils/toolLogic';
import { downloadDataUrl, downloadTextFile, isValidImageFile } from '../../utils/browser';

export function QrCodeGeneratorTool() {
  const [content, setContent] = useState('https://vijaychakra.tools');
  const [size, setSize] = useState(280);
  const [fgColor, setFgColor] = useState('#0F172A');
  const [bgColor, setBgColor] = useState('#FFFFFF');
  const [errorLevel, setErrorLevel] = useState<'L' | 'M' | 'Q' | 'H'>('M');
  const [pngUrl, setPngUrl] = useState('');
  const [svgMarkup, setSvgMarkup] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const value = content.trim();
    if (!value) {
      setPngUrl('');
      setSvgMarkup('');
      setError('Enter text or a URL to generate a QR code.');
      return;
    }
    setError('');
    QRCode.toDataURL(value, {
      width: size,
      margin: 2,
      errorCorrectionLevel: errorLevel,
      color: { dark: fgColor, light: bgColor },
    })
      .then((url) => {
        if (active) setPngUrl(url);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to generate QR code.');
      });

    QRCode.toString(value, {
      type: 'svg',
      width: size,
      margin: 2,
      errorCorrectionLevel: errorLevel,
      color: { dark: fgColor, light: bgColor },
    })
      .then((svg) => {
        if (active) setSvgMarkup(svg);
      })
      .catch(() => {
        // Handled by PNG error state
      });

    return () => {
      active = false;
    };
  }, [content, size, fgColor, bgColor, errorLevel]);

  return (
    <div className="grid lg:grid-cols-[1.15fr_0.85fr] gap-6 items-start">
      <div className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="qr-text" className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
            URL, Text, Email, or Wi-Fi String
          </label>
          <textarea
            id="qr-text"
            value={content}
            onChange={(e) => setContent(e.target.value)}
            rows={4}
            placeholder="https://example.com"
            className="w-full p-3.5 rounded-xl border border-zinc-300 dark:border-zinc-800 bg-white dark:bg-[#080A0E] text-zinc-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-sky-400/45 resize-none"
          />
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <label className="block space-y-1.5 text-xs text-zinc-600 dark:text-zinc-400">
            <span>Size ({size}px)</span>
            <input
              type="range"
              min={160}
              max={640}
              step={20}
              value={size}
              onChange={(e) => setSize(Number(e.target.value))}
              className="w-full accent-sky-400"
            />
          </label>

          <label className="block space-y-1.5 text-xs text-zinc-600 dark:text-zinc-400">
            <span>Error Correction</span>
            <select
              value={errorLevel}
              onChange={(e) => setErrorLevel(e.target.value as 'L' | 'M' | 'Q' | 'H')}
              className="w-full px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#0B0D12] text-zinc-900 dark:text-slate-100 text-xs"
            >
              <option value="L">Low (7%)</option>
              <option value="M">Medium (15%)</option>
              <option value="Q">Quartile (25%)</option>
              <option value="H">High (30%)</option>
            </select>
          </label>

          <label className="flex items-center justify-between px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-800 bg-white dark:bg-[#0B0D12] text-xs text-zinc-700 dark:text-zinc-300">
            Foreground Color
            <input
              type="color"
              value={fgColor}
              onChange={(e) => setFgColor(e.target.value)}
              className="w-8 h-6 rounded border-0 bg-transparent cursor-pointer"
            />
          </label>

          <label className="flex items-center justify-between px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-800 bg-white dark:bg-[#0B0D12] text-xs text-zinc-700 dark:text-zinc-300">
            Background Color
            <input
              type="color"
              value={bgColor}
              onChange={(e) => setBgColor(e.target.value)}
              className="w-8 h-6 rounded border-0 bg-transparent cursor-pointer"
            />
          </label>
        </div>

        <div className="flex flex-wrap gap-2 pt-2">
          <button
            type="button"
            disabled={!pngUrl}
            onClick={() => pngUrl && downloadDataUrl('vijaychakra-qr.png', pngUrl)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-sky-300 hover:bg-sky-200 disabled:opacity-40 text-zinc-950 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Download PNG
          </button>
          <button
            type="button"
            disabled={!svgMarkup}
            onClick={() => svgMarkup && downloadTextFile('vijaychakra-qr.svg', svgMarkup, 'image/svg+xml')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#0B0D12] text-zinc-700 dark:text-zinc-200 disabled:opacity-40 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Download SVG
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-zinc-300 dark:border-zinc-800 bg-zinc-100 dark:bg-[#080A0E] p-8 flex flex-col items-center justify-center min-h-[320px]">
        {error ? (
          <p className="text-sm text-rose-500 text-center">{error}</p>
        ) : pngUrl ? (
          <img
            src={pngUrl}
            alt="Generated QR code preview"
            className="rounded-lg shadow-sm max-w-[260px] w-full h-auto"
          />
        ) : (
          <p className="text-sm text-zinc-500">Generating preview...</p>
        )}
      </div>
    </div>
  );
}

export function PasswordStrengthTool() {
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);

  const analysis = useMemo(() => evaluatePasswordStrength(password), [password]);

  const barWidth = `${Math.min(100, (analysis.score + (password ? 1 : 0)) * 20)}%`;
  const barColor =
    analysis.score >= 4
      ? 'bg-emerald-500'
      : analysis.score === 3
        ? 'bg-sky-300'
        : analysis.score === 2
          ? 'bg-amber-500'
          : 'bg-rose-500';

  const checklist = [
    { ok: analysis.checks.length12, label: 'At least 12 characters long' },
    { ok: analysis.checks.hasLower, label: 'Contains lowercase letters (a-z)' },
    { ok: analysis.checks.hasUpper, label: 'Contains uppercase letters (A-Z)' },
    { ok: analysis.checks.hasDigit, label: 'Contains numbers (0-9)' },
    { ok: analysis.checks.hasSymbol, label: 'Contains special symbols (!@#...)' },
    { ok: analysis.checks.noCommonPattern, label: 'Avoids common dictionary sequences' },
  ];

  return (
    <div className="space-y-6 max-w-2xl">
      <div className="flex items-start gap-3 p-3.5 rounded-lg border border-sky-400/35 bg-sky-300/5 text-xs text-zinc-700 dark:text-zinc-300">
        <Lock className="w-4 h-4 text-sky-700 dark:text-sky-300 shrink-0 mt-0.5" />
        <span>
          <strong>100% Local-Only:</strong> Passwords entered below are evaluated strictly inside your browser memory. Nothing is saved to history, analytics, or any server.
        </span>
      </div>

      <div className="space-y-2">
        <label htmlFor="pwd-check" className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
          Test Password
        </label>
        <div className="relative">
          <input
            id="pwd-check"
            type={visible ? 'text' : 'password'}
            value={password}
            autoComplete="off"
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Type a password or passphrase to test locally..."
            className="w-full pr-12 pl-4 py-3 font-mono text-sm rounded-xl border border-zinc-300 dark:border-zinc-800 bg-white dark:bg-[#080A0E] text-zinc-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-400/45"
          />
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            aria-label={visible ? 'Hide password' : 'Show password'}
            className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-zinc-500 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
          >
            {visible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>
      </div>

      <div className="space-y-3">
        <div className="h-2 w-full rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
          <div className={`h-full transition-all duration-200 ${password ? barColor : 'w-0'}`} style={{ width: password ? barWidth : '0%' }} />
        </div>
        <div className="grid grid-cols-3 gap-4 pt-1">
          <div>
            <div className="text-xs text-zinc-500">Strength</div>
            <div className="text-base font-semibold font-display text-zinc-900 dark:text-white">{analysis.label}</div>
          </div>
          <div>
            <div className="text-xs text-zinc-500">Estimated Entropy</div>
            <div className="text-base font-semibold font-mono tabular-nums text-zinc-900 dark:text-white">{analysis.entropyBits} bits</div>
          </div>
          <div>
            <div className="text-xs text-zinc-500">Offline Crack Estimate</div>
            <div className="text-base font-semibold font-mono tabular-nums text-zinc-900 dark:text-white">{analysis.estimatedCrackTime}</div>
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-zinc-300 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0B0D12] divide-y divide-zinc-200 dark:divide-zinc-800">
        {checklist.map((item) => (
          <div key={item.label} className="flex items-center gap-2.5 px-4 py-2.5 text-xs">
            {item.ok ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
            ) : (
              <XCircle className="w-4 h-4 text-zinc-400 shrink-0" />
            )}
            <span className={item.ok ? 'text-zinc-900 dark:text-slate-100' : 'text-zinc-500'}>{item.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ImageCompressorTool() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [sourceName, setSourceName] = useState('');
  const [sourceSize, setSourceSize] = useState(0);
  const [naturalW, setNaturalW] = useState(0);
  const [naturalH, setNaturalH] = useState(0);
  const [targetW, setTargetW] = useState(0);
  const [quality, setQuality] = useState(0.82);
  const [format, setFormat] = useState<'image/webp' | 'image/jpeg' | 'image/png'>('image/webp');
  const [sourceImg, setSourceImg] = useState<HTMLImageElement | null>(null);
  const [outputUrl, setOutputUrl] = useState('');
  const [outputBytes, setOutputBytes] = useState(0);
  const [error, setError] = useState('');

  const resetAll = () => {
    setSourceName('');
    setSourceSize(0);
    setSourceImg(null);
    setOutputUrl('');
    setOutputBytes(0);
    setError('');
    setLoading(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (cameraInputRef.current) cameraInputRef.current.value = '';
  };

  const renderCompressed = (
    img: HTMLImageElement,
    width: number,
    qual: number,
    mime: 'image/webp' | 'image/jpeg' | 'image/png',
  ) => {
    const safeW = Math.max(16, Math.min(4000, Math.round(width || img.naturalWidth)));
    const ratio = img.naturalHeight / img.naturalWidth;
    const safeH = Math.max(16, Math.round(safeW * ratio));
    const canvas = document.createElement('canvas');
    canvas.width = safeW;
    canvas.height = safeH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    if (mime === 'image/jpeg') {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, safeW, safeH);
    }
    ctx.drawImage(img, 0, 0, safeW, safeH);
    const dataUrl = canvas.toDataURL(mime, mime === 'image/png' ? undefined : qual);
    setOutputUrl(dataUrl);
    const base64Len = dataUrl.split(',')[1]?.length || 0;
    setOutputBytes(Math.round((base64Len * 3) / 4));
  };

  const handleFile = (file: File | undefined) => {
    if (!file) return;
    const validation = isValidImageFile(file);
    if (!validation.valid) {
      setError(validation.error || 'Unsupported file.');
      return;
    }
    setError('');
    setLoading(true);
    setSourceName(file.name);
    setSourceSize(file.size);
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        setSourceImg(img);
        setNaturalW(img.naturalWidth);
        setNaturalH(img.naturalHeight);
        setTargetW(img.naturalWidth);
        renderCompressed(img, img.naturalWidth, quality, format);
        setLoading(false);
      };
      img.onerror = () => {
        setError('Could not decode this image file. Try another PNG, JPEG, or WebP file.');
        setLoading(false);
      };
      img.src = String(reader.result);
    };
    reader.onerror = () => {
      setError('Could not read the selected file.');
      setLoading(false);
    };
    reader.readAsDataURL(file);
  };

  useEffect(() => {
    if (sourceImg && targetW > 0) {
      renderCompressed(sourceImg, targetW, quality, format);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetW, quality, format]);

  const savingsPct =
    sourceSize > 0 && outputBytes > 0 ? Math.round(((sourceSize - outputBytes) / sourceSize) * 100) : 0;

  return (
    <div className="space-y-6">
      <div
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          handleFile(e.dataTransfer.files?.[0]);
        }}
        className={`rounded-xl border border-dashed p-6 sm:p-8 text-center transition-colors space-y-3 ${
          dragging
            ? 'border-[var(--vc-accent)] bg-sky-500/10'
            : 'border-slate-400 dark:border-zinc-700 bg-zinc-50 dark:bg-[#080A0E]'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={(e) => handleFile(e.target.files?.[0])}
        />
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => handleFile(e.target.files?.[0])}
        />
        <Upload className="w-6 h-6 mx-auto text-zinc-400" />
        <p className="text-sm font-medium text-zinc-900 dark:text-slate-100">
          {sourceName ? `Selected: ${sourceName}` : 'Drop an image here, or choose from your device'}
        </p>
        <p className="text-xs text-zinc-500">
          PNG, JPEG, or WebP · max 15 MB · processed locally (never uploaded).
        </p>
        <div className="flex flex-wrap justify-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[44px] px-4 text-xs font-semibold rounded-lg bg-[var(--vc-accent)] text-[var(--vc-accent-contrast)] cursor-pointer"
          >
            Choose Image
          </button>
          <button
            type="button"
            onClick={() => cameraInputRef.current?.click()}
            className="sm:hidden min-h-[44px] px-4 text-xs font-medium rounded-lg border border-[var(--vc-border-strong)] text-[var(--vc-text)] cursor-pointer"
          >
            Take Photo
          </button>
          {(sourceName || loading) && (
            <button
              type="button"
              onClick={resetAll}
              className="min-h-[44px] px-4 text-xs font-medium rounded-lg border border-[var(--vc-border-strong)] text-[var(--vc-text)] cursor-pointer"
            >
              Cancel / Reset
            </button>
          )}
        </div>
        {loading && (
          <div className="max-w-xs mx-auto pt-2 space-y-1" role="status" aria-live="polite">
            <div className="h-1.5 w-full rounded-full bg-[var(--vc-bg-subtle)] overflow-hidden">
              <div className="h-full w-2/3 bg-[var(--vc-accent)] rounded-full vc-skeleton" />
            </div>
            <p className="text-xs text-[var(--vc-text-muted)]">Compressing locally…</p>
          </div>
        )}
      </div>

      {error && <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}

      {sourceImg && (
        <div className="grid lg:grid-cols-[0.9fr_1.1fr] gap-6 items-start">
          <div className="space-y-4">
            <label className="block space-y-1.5 text-xs text-zinc-600 dark:text-zinc-400">
              <span>Output Width ({targetW}px · original {naturalW}×{naturalH})</span>
              <input
                type="range"
                min={Math.min(160, naturalW)}
                max={naturalW}
                value={targetW}
                onChange={(e) => setTargetW(Number(e.target.value))}
                className="w-full accent-sky-400"
              />
            </label>

            <label className="block space-y-1.5 text-xs text-zinc-600 dark:text-zinc-400">
              <span>Format</span>
              <select
                value={format}
                onChange={(e) => setFormat(e.target.value as 'image/webp' | 'image/jpeg' | 'image/png')}
                className="w-full px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#0B0D12] text-zinc-900 dark:text-slate-100 text-xs"
              >
                <option value="image/webp">WebP (Smallest)</option>
                <option value="image/jpeg">JPEG</option>
                <option value="image/png">PNG (Lossless)</option>
              </select>
            </label>

            {format !== 'image/png' && (
              <label className="block space-y-1.5 text-xs text-zinc-600 dark:text-zinc-400">
                <span>Quality ({Math.round(quality * 100)}%)</span>
                <input
                  type="range"
                  min={0.2}
                  max={0.98}
                  step={0.02}
                  value={quality}
                  onChange={(e) => setQuality(Number(e.target.value))}
                  className="w-full accent-sky-400"
                />
              </label>
            )}

            <div className="grid grid-cols-3 gap-3 pt-2 text-xs tabular-nums">
              <div className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0B0D12]">
                <div className="text-zinc-500">Original</div>
                <div className="font-mono font-semibold text-zinc-900 dark:text-white mt-0.5">{formatBytes(sourceSize)}</div>
              </div>
              <div className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0B0D12]">
                <div className="text-zinc-500">Compressed</div>
                <div className="font-mono font-semibold text-zinc-900 dark:text-white mt-0.5">{formatBytes(outputBytes)}</div>
              </div>
              <div className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0B0D12]">
                <div className="text-zinc-500">Change</div>
                <div className={`font-mono font-semibold mt-0.5 ${savingsPct >= 0 ? 'text-emerald-500' : 'text-amber-500'}`}>
                  {savingsPct >= 0 ? `-${savingsPct}%` : `+${Math.abs(savingsPct)}%`}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                const ext = format === 'image/webp' ? 'webp' : format === 'image/jpeg' ? 'jpg' : 'png';
                downloadDataUrl(`compressed-${targetW}w.${ext}`, outputUrl);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-sky-300 hover:bg-sky-200 text-zinc-950 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> Download Optimized Image
            </button>
          </div>

          <div className="rounded-xl border border-zinc-300 dark:border-zinc-800 bg-zinc-100 dark:bg-[#080A0E] p-4 flex items-center justify-center min-h-[260px]">
            {outputUrl && (
              <img src={outputUrl} alt="Compressed preview" className="max-h-80 w-auto rounded-lg object-contain" />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
