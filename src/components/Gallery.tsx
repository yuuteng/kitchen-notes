import { useRef, useState } from 'react';
import { photoUrl, type PhotoRef } from '../lib/api';

const arrow = (d: string) => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5 fill-none stroke-current [stroke-linecap:round] [stroke-linejoin:round] [stroke-width:2.4]">
    <path d={d} />
  </svg>
);

/** The photos of an entry: swipe on a phone, arrows with a mouse. One photo is shown plain. */
export default function Gallery({ photos, name, page }: { photos: PhotoRef[]; name: string; page: boolean }) {
  const strip = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const many = photos.length > 1;

  const onScroll = () => {
    const el = strip.current;
    if (el && el.clientWidth) setIndex(Math.max(0, Math.min(photos.length - 1, Math.round(el.scrollLeft / el.clientWidth))));
  };
  const go = (i: number) => {
    const el = strip.current;
    if (el) el.scrollTo({ left: i * el.clientWidth, behavior: 'smooth' });
  };

  // The phone page lays its content card over the bottom of the photo, so controls sit above that overlap.
  const low = page ? 'bottom-12' : 'bottom-3';

  return (
    <div className={`relative ${page ? '' : 'overflow-hidden rounded-[22px]'}`}>
      <div ref={strip} onScroll={onScroll} className="flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {photos.map((p, i) => (
          <img
            key={p.photo}
            src={photoUrl(p.photo)}
            alt={many ? `${name}的照片，第 ${i + 1} 张，共 ${photos.length} 张` : `${name}的照片`}
            loading={i === 0 ? 'eager' : 'lazy'}
            draggable={false}
            className={`w-full shrink-0 snap-center object-cover ${page ? 'h-[380px]' : 'h-56'}`}
          />
        ))}
      </div>

      {many && (
        <>
          <span className="absolute right-3 top-3 rounded-full bg-black/60 px-2.5 py-1 text-xs font-semibold tabular-nums">
            {index + 1} / {photos.length}
          </span>
          <div aria-hidden="true" className={`pointer-events-none absolute inset-x-0 flex justify-center gap-1.5 ${low}`}>
            {photos.map((p, i) => (
              <span key={p.photo} className={`h-1.5 rounded-full transition-all duration-300 ${i === index ? 'w-5 bg-accent' : 'w-1.5 bg-white/55'}`} />
            ))}
          </div>
          {/* Arrows are for mouse users; on a phone the strip is swiped. */}
          <button aria-label="上一张照片" disabled={index === 0} onClick={() => go(index - 1)} className="absolute left-2 top-1/2 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 disabled:invisible lg:flex">
            {arrow('M15 5l-7 7 7 7')}
          </button>
          <button aria-label="下一张照片" disabled={index === photos.length - 1} onClick={() => go(index + 1)} className="absolute right-2 top-1/2 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 disabled:invisible lg:flex">
            {arrow('M9 5l7 7-7 7')}
          </button>
        </>
      )}
    </div>
  );
}
