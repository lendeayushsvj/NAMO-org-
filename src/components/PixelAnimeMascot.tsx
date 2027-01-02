import React, { useEffect, useState } from 'react';
import pixelAnimeBoy from '../assets/images/pixel_anime_boy_1798883769627.jpg';
import pixelAnimeGirl from '../assets/images/pixel_anime_girl_1798883768778.jpg';

export type MascotVariant = 'boy' | 'girl';

const STORAGE_KEY = 'namo_ai_mascot';
const EVENT_NAME = 'namo-mascot-changed';

export function getSavedMascotVariant(): MascotVariant {
  if (typeof window === 'undefined') return 'boy';
  const raw = window.localStorage.getItem(STORAGE_KEY);
  return raw === 'girl' ? 'girl' : 'boy';
}

export function setSavedMascotVariant(variant: MascotVariant): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(STORAGE_KEY, variant);
  window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: variant }));
}

export function useMascotVariant(): [MascotVariant, (v: MascotVariant) => void] {
  const [variant, setVariant] = useState<MascotVariant>(() => getSavedMascotVariant());

  useEffect(() => {
    const onChange = (e: Event) => {
      const custom = e as CustomEvent<MascotVariant>;
      if (custom.detail === 'boy' || custom.detail === 'girl') {
        setVariant(custom.detail);
      } else {
        setVariant(getSavedMascotVariant());
      }
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) {
        setVariant(getSavedMascotVariant());
      }
    };
    window.addEventListener(EVENT_NAME, onChange);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(EVENT_NAME, onChange);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const update = (next: MascotVariant) => {
    setVariant(next);
    setSavedMascotVariant(next);
  };

  return [variant, update];
}

interface PixelAnimeMascotProps {
  variant?: MascotVariant;
  size?: 'sm' | 'md' | 'lg';
  animated?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'w-6 h-6',
  md: 'w-9 h-9',
  lg: 'w-12 h-12',
};

export const PixelAnimeMascot: React.FC<PixelAnimeMascotProps> = ({
  variant,
  size = 'sm',
  animated = true,
  className = '',
}) => {
  const [saved] = useMascotVariant();
  const active = variant ?? saved;
  const src = active === 'girl' ? pixelAnimeGirl : pixelAnimeBoy;
  const ring =
    active === 'girl'
      ? 'border-pink-400/70 bg-[#1a0d22]'
      : 'border-cyan-400/70 bg-[#0b1526]';

  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border ${ring} ${SIZE_CLASSES[size]} ${
        animated ? 'namo-pixel-float' : ''
      } ${className}`}
    >
      <img
        src={src}
        alt={active === 'girl' ? 'NAMO Pixel Anime Girl AI' : 'NAMO Pixel Anime Boy AI'}
        className="h-full w-full object-cover namo-pixel-img select-none"
        draggable={false}
      />
    </span>
  );
};

interface MascotToggleProps {
  compact?: boolean;
}

export const MascotToggle: React.FC<MascotToggleProps> = ({ compact = false }) => {
  const [variant, setVariant] = useMascotVariant();

  return (
    <div
      className="inline-flex items-center rounded-full border border-white/15 bg-black/40 p-0.5 text-[10px] font-bold"
      role="group"
      aria-label="Switch AI Mascot Style"
    >
      <button
        type="button"
        onClick={() => setVariant('boy')}
        className={`rounded-full px-2 py-0.5 transition-colors cursor-pointer ${
          variant === 'boy'
            ? 'bg-cyan-500/85 text-slate-950'
            : 'text-zinc-300 hover:text-white'
        }`}
        title="Anime Boy Pixel Mascot"
      >
        {compact ? '♂' : 'Boy'}
      </button>
      <button
        type="button"
        onClick={() => setVariant('girl')}
        className={`rounded-full px-2 py-0.5 transition-colors cursor-pointer ${
          variant === 'girl'
            ? 'bg-pink-500/85 text-white'
            : 'text-zinc-300 hover:text-white'
        }`}
        title="Anime Girl Pixel Mascot"
      >
        {compact ? '♀' : 'Girl'}
      </button>
    </div>
  );
};
