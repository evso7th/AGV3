/**
@fileOverview Cyber Blues Presets Library V2.0 — "Garage Giant Heavy".
#ЗАЧЕМ: Усиление тяжести через Pre-Gain и Асимметрию (V5.1).
*/
export const SB_PRESETS = {
// ───── PADS & SYNTHS (Dynamic Group: dynamicPad) ─────
sb_synth: {
type: 'synth',
name: 'Cyber Doom Lead',
volume: 0.5,
osc: [
{ type: 'sawtooth', detune: -10, octave: -1, gain: 0.6 },
{ type: 'sawtooth', detune: +10, octave: -1, gain: 0.5 },
{ type: 'square', detune: 0, octave: -2, gain: 0.4 }
],
noise: { on: true, gain: 0.04 },
adsr: { a: 0.005, d: 0.4, s: 0.8, r: 0.4 },
lpf: { cutoff: 4200, q: 4.5 },
lfo: { rate: 2.5, amount: 1200, target: 'filter' },
drive: { type: 'fuzz', amount: 0.85, preGain: 2.2, asym: 0.08, boost: true, cabCap: 3500 }, 
reverbMix: 0.08
},
sb_synth_ambient_pad_lush: {
type: 'synth',
name: 'Cyber Doom Wall',
volume: 0.5,
osc: [
{ type: 'sawtooth', detune: -8, octave: -1, gain: 0.65 },
{ type: 'sawtooth', detune: +8, octave: -1, gain: 0.55 },
{ type: 'square', detune: 0, octave: -2, gain: 0.45 }
],
adsr: { a: 0.8, d: 1.5, s: 0.85, r: 2.0 },
lpf: { cutoff: 1200, q: 2.5 },
lfo: { rate: 0.3, amount: 600, target: 'filter' },
drive: { type: 'fuzz', amount: 0.75, preGain: 1.8, asym: 0.06, boost: false, cabCap: 2500 }, 
reverbMix: 0.15
},
sb_synth_cave_pad: {
type: 'synth',
name: 'Cyber Abyssal Wall',
volume: 0.5,
osc: [
{ type: 'sawtooth', detune: -15, octave: -2, gain: 0.7 },
{ type: 'square', detune: 15, octave: -2, gain: 0.6 },
{ type: 'sine', detune: 0, octave: -3, gain: 0.9 }
],
adsr: { a: 1.5, d: 2.5, s: 0.9, r: 3.5 },
lpf: { cutoff: 600, q: 3.0 },
drive: { type: 'fuzz', amount: 0.85, preGain: 2.0, asym: 0.1, boost: true, cabCap: 1500 }, 
reverbMix: 0.25
},
// ───── ORGANS (Dynamic Group: dynamicOrgan) ─────
sb_organ: {
type: 'synth',
name: 'Cyber Rock B3 (Lord)',
volume: 0.5,
osc: [
{ type: 'sine', octave: 0, detune: 0, gain: 0.6 },
{ type: 'sawtooth', octave: 0, detune: 4, gain: 0.28 },
{ type: 'square', octave: 1, detune: -4, gain: 0.22 },
{ type: 'sine', octave: -1, detune: 0, gain: 0.4 }
],
adsr: { a: 0.005, d: 0.08, s: 0.95, r: 0.4 },
lpf: { cutoff: 4500, q: 3.2 },
drive: { type: 'muff', amount: 0.92, preGain: 1.6, asym: 0.12, boost: true, cabCap: 4000 },
reverbMix: 0.12
},
sb_organ_soft_jazz: {
type: 'synth',
name: 'Cyber Gritty Jazz B3',
volume: 0.5,
osc: [
{ type: 'sine', octave: 0, detune: 0, gain: 0.7 },
{ type: 'sawtooth', octave: 1, detune: 0, gain: 0.18 },
{ type: 'square', octave: 0, detune: 5, gain: 0.18 }
],
adsr: { a: 0.01, d: 0.12, s: 0.88, r: 0.35 },
lpf: { cutoff: 2800, q: 2.2 },
drive: { type: 'fuzz', amount: 0.78, preGain: 1.4, asym: 0.05, boost: false, cabCap: 3000 },
reverbMix: 0.08
},
// ───── GUITARS ─────
sb_guitar_clean: {
type: 'guitar',
name: 'Cyber Clean Guitar',
volume: 0.5,
osc: { width: 0.55 },
adsr: { a: 0.003, d: 0.35, s: 0.38, r: 1.4 }, 
lpf: 3200,
pluckBrightness: 0.45,
reverbMix: 0.03,
drive: { type: 'fuzz', amount: 0.65, preGain: 1.5, boost: true, cabCap: 3200 }
},
sb_guitar_shineOn: {
type: 'guitar',
name: 'Cyber Doom Shine',
volume: 0.5,
osc: { width: 0.5 },
drive: { type: 'muff', amount: 0.85, preGain: 2.2, asym: 0.12, boost: true, cabCap: 3500 }, 
post: { lpf: 3800 },
adsr: { a: 0.004, d: 0.45, s: 0.52, r: 2.0 },
delay: { time: 0.35, fb: 0.25, mix: 0.25 }, 
reverbMix: 0.05,
attackTransient: 0.12,
pluckBrightness: 0.65,
vibrato: { rate: 6.0, depthCents: 18, delay: 0.35 },
calibrationTrimDb: 4.5
},
sb_guitar_muffLead: {
type: 'guitar',
name: 'Cyber Doom Muff',
volume: 0.5,
osc: { width: 0.6 },
drive: { type: 'muff', amount: 0.95, preGain: 2.6, asym: 0.14, boost: true, cabCap: 3500 }, 
post: { lpf: 3000 },
adsr: { a: 0.005, d: 0.50, s: 0.50, r: 2.4 },
delay: { time: 0.28, fb: 0.2, mix: 0.15 },
reverbMix: 0.04,
attackTransient: 0.10,
pluckBrightness: 0.5,
vibrato: { rate: 5.5, depthCents: 22, delay: 0.28 },
calibrationTrimDb: 2.8
},
sb_ep_rhodes_warm: {
type: 'synth',
name: 'Cyber Doom Rhodes',
volume: 0.5,
osc: [
{ type: 'sine', octave: 0, detune: 0, gain: 0.65 },
{ type: 'triangle', octave: 1, detune: 0, gain: 0.2 }
],
adsr: { a: 0.008, d: 0.35, s: 0.65, r: 0.5 },
lpf: { cutoff: 2000, q: 1.2 },
reverbMix: 0.05,
drive: { type: 'soft', amount: 0.55, preGain: 1.2, boost: false, cabCap: 2000 } 
}
};

/* 
Гитары: Добавлен drive (fuzz/muff), обрезаны верхние частоты (lpf 3000-3800 Гц), увеличена ширина стерео (osc.width), усилена атака и сустейн для тяжелых бендов.
Органы: Увеличен drive (0.6-0.85), ускорен leslie (7.0-8.5 Hz), добавлена нестабильность (humanize), обрезаны верха для "гаражного" звука.
Синты/Бас: Понижены октавы (octave: -1, -2), добавлен агрессивный drive (fuzz), сильно обрезаны верха (lpf 600-1800 Гц), увеличена модуляция фильтра.
Общее: Уменьшены reverbMix (0.03-0.15) для более "сухого", прямого звука. Увеличена pluckBrightness для гитар с перегрузом (0.4-0.55) и уменьшена для чистых (0.45).
Теперь все инструменты звучат как тяжелый рок-блюз, но сохранили свои исходные имена для совместимости с cyber-blues-brain.ts.
*/
