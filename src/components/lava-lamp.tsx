"use client";

import React, { useEffect, useRef, useMemo } from 'react';
import styles from './lava-lamp.module.css';
import { cn } from '@/lib/utils';
import type { Genre } from '@/types/music';
import { useIsMobile } from '@/hooks/use-mobile';

interface LavaLampProps {
  genre: Genre;
  tension: number;
  tempo: number;
  className?: string;
}

const GENRE_PALETTES: Record<string, any> = {
  ambient: {
    bg1: 'rgb(108, 0, 162)', bg2: 'rgb(0, 17, 82)',
    c1: '18, 113, 255', c2: '221, 74, 255', c3: '100, 220, 255', c4: '200, 50, 50', c5: '180, 180, 50',
    interactive: '140, 100, 255'
  },
  psybient: {
    bg1: 'rgb(75, 0, 130)', bg2: 'rgb(25, 25, 112)',
    c1: '148, 0, 211', c2: '199, 21, 133', c3: '0, 191, 255', c4: '255, 20, 147', c5: '255, 105, 180',
    interactive: '255, 0, 255'
  },
  blues: {
    bg1: 'rgb(15, 32, 39)', bg2: 'rgb(44, 83, 100)',
    c1: '0, 0, 255', c2: '100, 149, 237', c3: '0, 191, 255', c4: '70, 130, 180', c5: '176, 196, 222',
    interactive: '255, 255, 255'
  },
  cyber_blues: {
    bg1: 'rgb(20, 20, 20)', bg2: 'rgb(60, 0, 0)',
    c1: '255, 0, 0', c2: '139, 0, 0', c3: '128, 128, 128', c4: '0, 0, 0', c5: '255, 69, 0',
    interactive: '255, 0, 0'
  },
  reggae: {
    bg1: 'rgb(0, 100, 0)', bg2: 'rgb(139, 69, 19)',
    c1: '34, 139, 34', c2: '255, 215, 0', c3: '178, 34, 34', c4: '0, 0, 0', c5: '154, 205, 50',
    interactive: '255, 215, 0'
  },
  foundry: {
    bg1: 'rgb(30, 30, 30)', bg2: 'rgb(80, 50, 20)',
    c1: '255, 140, 0', c2: '128, 128, 128', c3: '211, 211, 211', c4: '139, 69, 19', c5: '255, 69, 0',
    interactive: '255, 140, 0'
  }
};

export function LavaLamp({ genre, tension, tempo, className }: LavaLampProps) {
  const interRef = useRef<HTMLDivElement>(null);
  const isMobile = useIsMobile();
  
  useEffect(() => {
    if (isMobile) return;

    let curX = 0;
    let curY = 0;
    let tgX = 0;
    let tgY = 0;
    let rafId = 0;

    const move = () => {
      curX += (tgX - curX) / 20;
      curY += (tgY - curY) / 20;
      if (interRef.current) {
        interRef.current.style.transform = `translate(${Math.round(curX)}px, ${Math.round(curY)}px)`;
      }
      rafId = requestAnimationFrame(move);
    };

    const handleMouseMove = (event: MouseEvent) => {
      tgX = event.clientX;
      tgY = event.clientY;
    };

    window.addEventListener('mousemove', handleMouseMove);
    rafId = requestAnimationFrame(move);

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      cancelAnimationFrame(rafId);
    };
  }, [isMobile]);

  const palette = useMemo(() => GENRE_PALETTES[genre] || GENRE_PALETTES.ambient, [genre]);
  
  const beatDuration = 60 / (tempo || 75);
  const speedMult = 0.5 + (tension * 1.5);

  const dynamicStyles = {
    '--color-bg1': palette.bg1,
    '--color-bg2': palette.bg2,
    '--color1': palette.c1,
    '--color2': palette.c2,
    '--color3': palette.c3,
    '--color4': palette.c4,
    '--color5': palette.c5,
    '--color-interactive': palette.interactive,
    '--circle-size': '80%',
    '--blending': 'hard-light',
    // #ЗАЧЕМ: ПЛАН №2201. Замедление анимации в 2 раза (множители удвоены) для более вязкого эффекта.
    '--speed-v': `${(beatDuration * 16) / speedMult}s`,
    '--speed-c1': `${(beatDuration * 24) / speedMult}s`,
    '--speed-c2': `${(beatDuration * 32) / speedMult}s`,
    '--speed-h': `${(beatDuration * 40) / speedMult}s`,
    '--speed-rot': `${(beatDuration * 48) / speedMult}s`,
  } as React.CSSProperties;

  return (
    <div className={cn(styles.gradientBg, className)} style={dynamicStyles} data-mobile={isMobile}>
      {!isMobile && (
        <svg className={styles.svgFilters} xmlns="http://www.w3.org/2000/svg">
          <defs>
            <filter id="goo">
              <feGaussianBlur in="SourceGraphic" stdDeviation="10" result="blur" />
              <feColorMatrix in="blur" mode="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 18 -8" result="goo" />
              <feBlend in="SourceGraphic" in2="goo" />
            </filter>
          </defs>
        </svg>
      )}
      <div className={styles.gradientsContainer}>
        <div className={cn(styles.blob, styles.g1)}></div>
        <div className={cn(styles.blob, styles.g2)}></div>
        <div className={cn(styles.blob, styles.g3)}></div>
        <div className={cn(styles.blob, styles.g4)}></div>
        <div className={cn(styles.blob, styles.g5)}></div>
        {!isMobile && <div ref={interRef} className={styles.interactive}></div>}
      </div>
    </div>
  );
}
