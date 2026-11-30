import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'motion/react';
import { photoUrl, type PhotoRef } from '../lib/api';
import { EASE } from '../lib/hooks';

const icon = (d: string) => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className="h-6 w-6 fill-none stroke-current [stroke-linecap:round] [stroke-linejoin:round] [stroke-width:2.4]">
    <path d={d} />
  </svg>
);

const ROUND = 'absolute flex h-12 w-12 items-center justify-center rounded-full border border-white/20 bg-white/10 text-ink';

/** Full-screen viewer for the photos of an entry, opened on the photo at `start`. */
export default function Lightbox({ photos, name, start, onClose }: { photos: PhotoRef[]; name: string; start: number; onClose: (index: number) => void }) {
  const strip = useRef<HTMLDivElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const [index, setIndex] = useState(start);
  const many = photos.length > 1;

  const go = (i: number) => {
    const el = strip.current;
    if (el) el.scrollTo({ left: Math.max(0, Math.min(photos.length - 1, i)) * el.clientWidth, behavior: 'smooth' });
  };
  const onScroll = () => {
    const el = strip.current;
    if (el && el.clientWidth) setIndex(Math.max(0, Math.min(photos.length - 1, Math.round(el.scrollLeft / el.clientWidth))));
  };

  useLayoutEffect(() => {
    const el = strip.current;
    if (el) el.scrollLeft = start * el.clientWidth;
  }, [start]);

  useEffect(() => {
    closeBtn.current?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = overflow;
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose(index);
      else if (e.key === 'ArrowLeft') go(index - 1);
      else if (e.key === 'ArrowRight') go(index + 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return createPortal(
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label={`${name}的照片`}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3, ease: EASE }}
      className="fixed inset-0 z-[60] bg-black/92"
    >
      <motion.div
        ref={strip}
        onScroll={onScroll}
        initial={{ scale: 0.94 }}
        animate={{ scale: 1 }}
        exit={{ scale: 0.96 }}
        transition={{ duration: 0.45, ease: EASE }}
        className="flex h-full snap-x snap-mandatory overflow-x-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {photos.map((p, i) => (
          <div key={p.photo} onClick={() => onClose(index)} className="flex h-full w-full shrink-0 snap-center items-center justify-center px-3 py-20 lg:px-24 lg:py-12">
            <img
              src={photoUrl(p.photo)}
              alt={many ? `${name}的照片，第 ${i + 1} 张，共 ${photos.length} 张` : `${name}的照片`}
              draggable={false}
              onClick={(e) => e.stopPropagation()}
              className="max-h-full max-w-full rounded-2xl object-contain"
            />
          </div>
        ))}
      </motion.div>

      <button ref={closeBtn} aria-label="关闭" onClick={() => onClose(index)} className={`${ROUND} right-4 top-[max(1rem,env(safe-area-inset-top))]`}>
        {icon('M6 6l12 12M18 6L6 18')}
      </button>

      {many && (
        <>
          <span className="absolute left-4 top-[max(1.5rem,calc(env(safe-area-inset-top)+0.5rem))] rounded-full bg-white/10 px-3 py-1.5 text-sm font-semibold tabular-nums">
            {index + 1} / {photos.length}
          </span>
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-[max(1.5rem,env(safe-area-inset-bottom))] flex justify-center gap-1.5">
            {photos.map((p, i) => (
              <span key={p.photo} className={`h-1.5 rounded-full transition-all duration-300 ${i === index ? 'w-5 bg-accent' : 'w-1.5 bg-white/55'}`} />
            ))}
          </div>
          <button aria-label="上一张照片" disabled={index === 0} onClick={() => go(index - 1)} className={`${ROUND} left-5 top-1/2 !hidden -translate-y-1/2 disabled:invisible lg:!flex`}>
            {icon('M15 5l-7 7 7 7')}
          </button>
          <button aria-label="下一张照片" disabled={index === photos.length - 1} onClick={() => go(index + 1)} className={`${ROUND} right-5 top-1/2 !hidden -translate-y-1/2 disabled:invisible lg:!flex`}>
            {icon('M9 5l7 7-7 7')}
          </button>
        </>
      )}
    </motion.div>,
    document.body,
  );
}
