/**
 * @fileOverview DSP Curve Singleton V1.0.
 * #ЗАЧЕМ: Ликвидация аллокаций памяти (GC Churn) при создании инструментов.
 * #ЧТО: Статическое хранилище предрассчитанных кривых сатурации и овердрайва.
 */

const CURVE_SIZE = 8192; // Оптимальный размер для WaveShaperNode
const cache = new Map<string, Float32Array>();

export const getSharedCurve = (id: string, factory: () => Float32Array): Float32Array => {
    if (cache.has(id)) return cache.get(id)!;
    const curve = factory();
    cache.set(id, curve);
    return curve;
};

/**
 * Создает кривую мягкой сатурации (Warmth)
 */
export const createWarmthCurve = (k: number): Float32Array => {
    const c = new Float32Array(CURVE_SIZE);
    const denom = Math.tanh(k);
    for (let i = 0; i < CURVE_SIZE; i++) {
        const x = (i / (CURVE_SIZE - 1)) * 2 - 1;
        c[i] = Math.tanh(x * k) / denom;
    }
    return c;
};

/**
 * Создает кривую классического овердрайва
 */
export const createOverdriveCurve = (amount: number): Float32Array => {
    const k = amount * 10;
    const c = new Float32Array(CURVE_SIZE);
    const deg = Math.PI / 180;
    for (let i = 0; i < CURVE_SIZE; i++) {
        const x = (i / (CURVE_SIZE - 1)) * 2 - 1;
        c[i] = (3 + k) * x * 20 * deg / (Math.PI + k * Math.abs(x));
    }
    return c;
};
