'use client';

import React, { useRef, useEffect } from 'react';
import { useAudioEngine } from '@/contexts/audio-engine-context';

interface SpectrumAnalyzerProps {
    info?: string;
}

/**
 * @fileOverview Spectrum Analyzer V1.3 — "rAF Cycle Control".
 * #ЗАЧЕМ: ПЛАН №3805 (Этап 2). Остановка цикла анимации при паузе.
 */
export const SpectrumAnalyzer: React.FC<SpectrumAnalyzerProps> = ({ info }) => {
    const { analyser, isPlaying } = useAudioEngine();
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const requestRef = useRef<number>();
    
    // Кэшируем размеры для исключения Layout Thrashing
    const dimsRef = useRef({ w: 0, h: 0 });

    useEffect(() => {
        if (!analyser || !canvasRef.current) return;

        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d', { alpha: false }); // Оптимизация для непрозрачного фона
        if (!ctx) return;

        dimsRef.current = { w: canvas.width, h: canvas.height };

        const bufferLength = analyser.frequencyBinCount;
        const dataArray = new Uint8Array(bufferLength);
        
        let lastTime = 0;
        const interval = 1000 / 30; // Цель: строго 30 FPS

        const draw = (currentTime: number) => {
            // #ЗАЧЕМ: ПЛАН №3805. Если не играем — гасим цикл rAF.
            if (!isPlaying) {
                ctx.fillStyle = '#000000';
                ctx.fillRect(0, 0, dimsRef.current.w, dimsRef.current.h);
                requestRef.current = undefined;
                return;
            }

            requestRef.current = requestAnimationFrame(draw);

            const delta = currentTime - lastTime;
            if (delta < interval) return;
            lastTime = currentTime - (delta % interval);

            analyser.getByteFrequencyData(dataArray);

            const { w, h } = dimsRef.current;

            // Очистка (черный фон)
            ctx.fillStyle = '#000000';
            ctx.fillRect(0, 0, w, h);

            const barCount = 64; 
            const barWidth = (w / barCount) * 0.8;
            const gap = (w / barCount) * 0.2;
            
            for (let i = 0; i < barCount; i++) {
                const dataIdx = Math.floor(i * (bufferLength / barCount) * 0.6);
                const barHeight = (dataArray[dataIdx] / 255) * h;

                const hue = 270; 
                const saturation = 25 + (dataArray[dataIdx] / 255) * 50;
                const lightness = 40 + (dataArray[dataIdx] / 255) * 20;
                
                ctx.fillStyle = `hsl(${hue}, ${saturation}%, ${lightness}%)`;
                
                const x = i * (barWidth + gap);
                const y = h - barHeight;
                
                // Рисуем прямоугольники без теней для скорости
                ctx.fillRect(x, y, barWidth, barHeight);
            }
        };

        // Запускаем или возобновляем цикл при старте
        if (isPlaying) {
            requestRef.current = requestAnimationFrame(draw);
        }

        return () => {
            if (requestRef.current) cancelAnimationFrame(requestRef.current);
        };
    }, [analyser, isPlaying]); // Зависимость от isPlaying важна для рестарта rAF

    return (
        <div className="w-full h-full flex flex-col items-center justify-center bg-black rounded-lg p-4 border border-primary/10 relative overflow-hidden">
            {info && isPlaying && (
                <div className="absolute top-4 left-4 z-50 pointer-events-none">
                    <p className="text-[10px] font-black uppercase tracking-widest text-primary/90 bg-black/60 px-2.5 py-1.5 rounded-md border border-primary/20 backdrop-blur-md">
                        {info}
                    </p>
                </div>
            )}

            <canvas 
                ref={canvasRef} 
                width={800} 
                height={300} 
                className="w-full h-full max-h-[300px] pointer-events-none"
            />
            {!isPlaying && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/40 backdrop-blur-sm">
                    <p className="text-[10px] font-black uppercase tracking-[0.2em] text-primary animate-pulse">
                        Waiting for signal...
                    </p>
                </div>
            )}
        </div>
    );
};
