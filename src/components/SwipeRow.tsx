import { Trash2 } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';

const THRESHOLD = 0.35; // fraction of the row width that commits a delete

/**
 * Swipe left to delete (with the caller offering Undo). Vertical scrolling is untouched:
 * a drag only becomes a swipe once it is clearly horizontal. Taps still reach the child.
 */
export function SwipeRow({ children, onDelete, label }: { children: ReactNode; onDelete: () => void; label: string }) {
  const [dx, setDx] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const start = useRef<{ x: number; y: number; w: number; swiping: boolean; moved: boolean } | null>(null);
  const suppressClick = useRef(false);
  const box = useRef<HTMLDivElement>(null);

  const end = () => {
    const s = start.current;
    start.current = null;
    if (!s) return;
    if (s.moved) {
      suppressClick.current = true;
      window.setTimeout(() => {
        suppressClick.current = false;
      }, 0);
    }
    if (s.swiping && -dx > s.w * THRESHOLD) {
      setLeaving(true);
      setDx(-s.w);
      window.setTimeout(onDelete, 160);
    } else setDx(0);
  };

  return (
    <div ref={box} className="relative overflow-hidden">
      {dx < 0 && (
        <div className="absolute inset-0 flex items-center justify-end bg-danger px-5 text-white" aria-hidden="true">
          <Trash2 className="size-5" />
          <span className="ml-2 text-sm font-semibold">Delete</span>
        </div>
      )}
      <div
        className="relative bg-surface"
        style={{ transform: `translateX(${dx}px)`, transition: start.current?.swiping ? 'none' : 'transform 160ms ease-out', touchAction: 'pan-y', opacity: leaving ? 0.6 : 1 }}
        onPointerDown={(e) => {
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          start.current = { x: e.clientX, y: e.clientY, w: box.current?.offsetWidth ?? 320, swiping: false, moved: false };
        }}
        onPointerMove={(e) => {
          const s = start.current;
          if (!s) return;
          const mx = e.clientX - s.x;
          const my = e.clientY - s.y;
          if (!s.swiping) {
            if (Math.abs(mx) > 10 && Math.abs(mx) > Math.abs(my) * 1.5 && mx < 0) {
              s.swiping = true;
              e.currentTarget.setPointerCapture(e.pointerId);
            } else if (Math.abs(my) > 10) {
              start.current = null; // vertical scroll — leave it alone
              return;
            } else return;
          }
          s.moved = true;
          setDx(Math.min(0, mx));
        }}
        onPointerUp={end}
        onPointerCancel={() => {
          start.current = null;
          setDx(0);
        }}
        onClickCapture={(e) => {
          // A swipe that snapped back shouldn't also count as a tap.
          if (suppressClick.current || dx !== 0) {
            suppressClick.current = false;
            e.stopPropagation();
            e.preventDefault();
          }
        }}
      >
        {children}
      </div>
      <span className="sr-only">{label}: swipe left to delete</span>
    </div>
  );
}
