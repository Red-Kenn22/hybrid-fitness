import { CameraOff } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

interface DetectorLike {
  detect(source: HTMLVideoElement): Promise<{ rawValue: string }[]>;
}
type DetectorCtor = new (opts: { formats: string[] }) => DetectorLike;

const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e'];

/**
 * Native BarcodeDetector on Android Chrome; otherwise the zxing-wasm ponyfill (iOS Safari,
 * desktop Firefox). The WASM is bundled & precached rather than fetched from a CDN, so
 * scanning works offline.
 */
async function getDetector(): Promise<DetectorCtor> {
  const Native = (globalThis as { BarcodeDetector?: DetectorCtor & { getSupportedFormats?: () => Promise<string[]> } })
    .BarcodeDetector;
  if (Native?.getSupportedFormats) {
    try {
      const supported = await Native.getSupportedFormats();
      if (supported.includes('ean_13')) return Native;
    } catch {
      /* fall through to ponyfill */
    }
  }
  const [{ BarcodeDetector, prepareZXingModule }, wasm] = await Promise.all([
    import('barcode-detector/ponyfill'),
    import('zxing-wasm/reader/zxing_reader.wasm?url'),
  ]);
  prepareZXingModule({
    overrides: {
      locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? wasm.default : prefix + path),
    },
  });
  return BarcodeDetector as unknown as DetectorCtor;
}

type ScanState = 'starting' | 'scanning' | 'denied' | 'unsupported' | 'error';

export function BarcodeScanner({ onDetected }: { onDetected: (code: string) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const callback = useRef(onDetected);
  callback.current = onDetected;
  const [state, setState] = useState<ScanState>('starting');

  useEffect(() => {
    let stream: MediaStream | null = null;
    let timer: number | undefined;
    let stopped = false;

    void (async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setState('unsupported');
        return;
      }
      try {
        const Detector = await getDetector();
        const detector = new Detector({ formats: FORMATS });
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        const video = videoRef.current;
        if (stopped || !video) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        video.srcObject = stream;
        await video.play();
        setState('scanning');

        const tick = async () => {
          if (stopped) return;
          if (video.readyState >= 2) {
            try {
              const codes = await detector.detect(video);
              const hit = codes.find((c) => /^\d{8,14}$/.test(c.rawValue));
              if (hit && !stopped) {
                stopped = true;
                navigator.vibrate?.(60);
                stream?.getTracks().forEach((t) => t.stop());
                callback.current(hit.rawValue);
                return;
              }
            } catch {
              /* transient decode errors are normal */
            }
          }
          timer = window.setTimeout(() => void tick(), 180);
        };
        void tick();
      } catch (err) {
        if (stopped) return;
        const name = err instanceof DOMException ? err.name : '';
        setState(name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : name === 'NotFoundError' ? 'unsupported' : 'error');
      }
    })();

    return () => {
      stopped = true;
      window.clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  if (state === 'denied' || state === 'unsupported' || state === 'error') {
    return (
      <div className="flex aspect-[4/3] flex-col items-center justify-center gap-2 rounded-2xl bg-surface-2 p-6 text-center">
        <CameraOff className="size-8 text-muted" aria-hidden="true" />
        <p className="font-semibold">
          {state === 'denied' ? 'Camera access was blocked' : state === 'unsupported' ? 'No camera available' : 'Couldn’t start the camera'}
        </p>
        <p className="text-sm text-muted">
          {state === 'denied'
            ? 'Allow camera access for this site in your browser settings, or type the barcode below.'
            : 'Type the barcode number below instead.'}
        </p>
      </div>
    );
  }

  return (
    <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-black">
      <video ref={videoRef} className="size-full object-cover" playsInline muted autoPlay aria-label="Camera preview" />
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <div className="h-28 w-4/5 rounded-xl border-2 border-accent/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
      </div>
      <p className="absolute inset-x-0 bottom-2 text-center text-xs font-medium text-white/90">
        {state === 'starting' ? 'Starting camera…' : 'Line the barcode up inside the box'}
      </p>
    </div>
  );
}
