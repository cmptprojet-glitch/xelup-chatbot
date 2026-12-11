import {
  CameraIcon,
  CheckIcon,
  FlipHorizontal2Icon,
  GraduationCapIcon,
  ListChecksIcon,
  PaperclipIcon,
  RotateCcwIcon,
  SparklesIcon,
  UploadIcon,
  XIcon,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import type { Attachment } from '../types/chat';

interface CameraScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  subjects: string[];
  defaultSubject?: string;
  onSubmitScan: (payload: {
    attachment: Attachment;
    subject: string;
    prompt: string;
    mode: 'solve_steps' | 'exam' | 'attach';
  }) => void;
}

export function CameraScannerModal({
  isOpen,
  onClose,
  subjects,
  defaultSubject,
  onSubmitScan,
}: CameraScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const [capturedDataUrl, setCapturedDataUrl] = useState<string | null>(null);
  const [capturedName, setCapturedName] = useState('scan_exercice.jpg');
  const [selectedSubject, setSelectedSubject] = useState(
    defaultSubject && defaultSubject !== 'Général'
      ? defaultSubject
      : subjects[0] ?? 'Général'
  );
  const [note, setNote] = useState('');

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraReady(false);
  }, []);

  const startCamera = useCallback(
    async (facing: 'environment' | 'user') => {
      stopStream();
      setCameraError(null);
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setCameraError(
          "La caméra en direct n'est pas disponible sur cet appareil. Importez une photo ci-dessous."
        );
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facing },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }
        setCameraReady(true);
      } catch {
        setCameraError(
          "Accès à la caméra refusé ou indisponible. Vous pouvez prendre ou importer une photo de votre exercice."
        );
      }
    },
    [stopStream]
  );

  useEffect(() => {
    if (!isOpen) {
      stopStream();
      setCapturedDataUrl(null);
      setNote('');
      setCameraError(null);
      return;
    }
    setSelectedSubject(
      defaultSubject && defaultSubject !== 'Général'
        ? defaultSubject
        : subjects[0] ?? 'Général'
    );
    if (!capturedDataUrl) {
      void startCamera(facingMode);
    }
    return () => {
      stopStream();
    };
  }, [isOpen, facingMode, capturedDataUrl, defaultSubject, subjects, startCamera, stopStream]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleCapturePhoto = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !video.videoWidth) return;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
    setCapturedDataUrl(dataUrl);
    setCapturedName(`exercice_${new Date().toISOString().slice(11, 19).replace(/:/g, '')}.jpg`);
    stopStream();
  };

  const handleFilePick = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setCapturedDataUrl(String(reader.result ?? ''));
      setCapturedName(file.name || 'exercice.jpg');
      stopStream();
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleRetake = () => {
    setCapturedDataUrl(null);
    void startCamera(facingMode);
  };

  const buildAttachment = (): Attachment | null => {
    if (!capturedDataUrl) return null;
    const base64Len = capturedDataUrl.split(',')[1]?.length ?? 0;
    const estimatedSize = Math.round((base64Len * 3) / 4);
    return {
      id: `scan_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: capturedName,
      mimeType: capturedDataUrl.startsWith('data:image/png') ? 'image/png' : 'image/jpeg',
      size: estimatedSize || 120_000,
      dataUrl: capturedDataUrl,
    };
  };

  const submitWithMode = (mode: 'solve_steps' | 'exam' | 'attach') => {
    const attachment = buildAttachment();
    if (!attachment) return;
    const extra = note.trim() ? ` Précision de l'élève : ${note.trim()}` : '';
    const prompt =
      mode === 'solve_steps'
        ? `Voici un exercice scanné en ${selectedSubject}. Analyse l'énoncé et résous-le strictement pas à pas (données, méthode, étapes détaillées, vérification et pièges).${extra}`
        : mode === 'exam'
          ? `Mode examen sur cet exercice scanné (${selectedSubject}) : guide-moi étape par étape par rappel actif, pose-moi une première question de méthode ou vérifie mon raisonnement pour que je mémorise durablement.${extra}`
          : note.trim();
    onSubmitScan({
      attachment,
      subject: selectedSubject,
      prompt,
      mode,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="camera-scanner-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--card)] shadow-[var(--shadow-float)]"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-center justify-between gap-3 border-b border-[var(--border)] px-5 py-3.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-[var(--primary)]/12 text-[var(--primary)]">
              <CameraIcon className="size-4" />
            </span>
            <div className="min-w-0">
              <h2
                id="camera-scanner-title"
                className="truncate text-[14.5px] font-semibold text-[var(--foreground)]"
              >
                Scanner un exercice (Caméra)
              </h2>
              <p className="text-[11.5px] text-[var(--muted-foreground)]">
                Capture un énoncé ou une copie pour le résoudre pas à pas avec Nova AI.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex size-8 shrink-0 items-center justify-center rounded-lg text-[var(--muted-foreground)] hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
            aria-label="Fermer le scanner"
          >
            <XIcon className="size-4" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Viewport */}
          <div className="relative overflow-hidden rounded-2xl border border-[var(--border)] bg-black/90 aspect-[4/3] flex items-center justify-center">
            {capturedDataUrl ? (
              <img
                src={capturedDataUrl}
                alt="Exercice capturé"
                className="h-full w-full object-contain"
              />
            ) : cameraError ? (
              <div className="flex max-w-sm flex-col items-center gap-3 px-6 text-center text-white/85">
                <CameraIcon className="size-9 text-white/50" />
                <p className="text-[13px] leading-relaxed">{cameraError}</p>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex h-9 items-center gap-2 rounded-xl bg-[var(--primary)] px-4 text-[12.5px] font-medium text-[var(--primary-foreground)] hover:opacity-90"
                >
                  <UploadIcon className="size-4" />
                  <span>Importer / Prendre une photo</span>
                </button>
              </div>
            ) : (
              <>
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  autoPlay
                  className="h-full w-full object-cover"
                />
                {/* Framing reticle */}
                <div className="pointer-events-none absolute inset-6 rounded-xl border-2 border-dashed border-white/45">
                  <span className="absolute top-2 left-2 rounded-md bg-black/55 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-white/90">
                    Cadre exercice
                  </span>
                </div>
                {!cameraReady && (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/45 text-[12.5px] text-white/80">
                    Initialisation de la caméra...
                  </div>
                )}
              </>
            )}
            <canvas ref={canvasRef} className="hidden" />
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleFilePick}
              className="hidden"
            />
          </div>

          {/* Camera controls bar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            {!capturedDataUrl ? (
              <>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'))
                    }
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 text-[12px] font-medium text-[var(--foreground)] hover:bg-[var(--accent)]"
                  >
                    <FlipHorizontal2Icon className="size-3.5" />
                    <span>Changer caméra</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 text-[12px] font-medium text-[var(--foreground)] hover:bg-[var(--accent)]"
                  >
                    <UploadIcon className="size-3.5" />
                    <span>Importer image</span>
                  </button>
                </div>

                <button
                  type="button"
                  disabled={!cameraReady}
                  onClick={handleCapturePhoto}
                  className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--primary)] px-4 text-[13px] font-semibold text-[var(--primary-foreground)] transition-opacity hover:opacity-90 disabled:opacity-45"
                >
                  <CameraIcon className="size-4" />
                  <span>Capturer l&apos;exercice</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleRetake}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 text-[12px] font-medium text-[var(--foreground)] hover:bg-[var(--accent)]"
                >
                  <RotateCcwIcon className="size-3.5" />
                  <span>Reprendre la photo</span>
                </button>
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/12 px-2.5 py-1 text-[12px] font-medium text-emerald-700 dark:text-emerald-300">
                  <CheckIcon className="size-3.5" />
                  Image prête ({capturedName})
                </span>
              </>
            )}
          </div>

          {/* Subject & Optional Guidance */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="block text-[12px] font-medium text-[var(--muted-foreground)]">
              Matière
              <select
                value={selectedSubject}
                onChange={(e) => setSelectedSubject(e.target.value)}
                className="mt-1 h-9 w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-2.5 text-[12.5px] text-[var(--foreground)]"
              >
                {['Général', ...subjects.filter((s) => s !== 'Général')].map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-[12px] font-medium text-[var(--muted-foreground)] sm:col-span-2">
              Précision (optionnelle)
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Ex : Explique surtout la question 2b, ou vérifie mon raisonnement..."
                className="mt-1 h-9 w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 text-[12.5px] text-[var(--foreground)] placeholder:text-[var(--muted-foreground)]"
              />
            </label>
          </div>
        </div>

        <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border)] bg-[var(--muted)]/40 px-5 py-3.5">
          <button
            type="button"
            disabled={!capturedDataUrl}
            onClick={() => submitWithMode('attach')}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--card)] px-3.5 text-[12.5px] font-medium text-[var(--foreground)] hover:bg-[var(--accent)] disabled:opacity-45"
          >
            <PaperclipIcon className="size-3.5" />
            <span>Joindre au chat</span>
          </button>
          <button
            type="button"
            disabled={!capturedDataUrl}
            onClick={() => submitWithMode('exam')}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--primary)]/40 bg-[var(--primary)]/10 px-3.5 text-[12.5px] font-semibold text-[var(--primary)] hover:bg-[var(--primary)]/15 disabled:opacity-45"
          >
            <GraduationCapIcon className="size-4" />
            <span>Mode examen</span>
          </button>
          <button
            type="button"
            disabled={!capturedDataUrl}
            onClick={() => submitWithMode('solve_steps')}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--primary)] px-4 text-[12.5px] font-semibold text-[var(--primary-foreground)] hover:opacity-90 disabled:opacity-45"
          >
            <ListChecksIcon className="size-4" />
            <span>Résoudre pas à pas</span>
            <SparklesIcon className="size-3.5" />
          </button>
        </footer>
      </div>
    </div>
  );
}
