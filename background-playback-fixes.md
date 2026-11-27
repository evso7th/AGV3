# Руководство по обеспечению стабильного фонового воспроизведения (Mobile Background Playback & MediaSession) для AGV3

Данный документ содержит готовую к внедрению архитектуру и пошаговые фрагменты кода для решения проблем с фоновым воспроизведением в мобильных браузерах (Android Chromium / iOS Safari), включая заикания, рассинхрон воркера и засыпание `AudioContext`.

---

## 1. Архитектура и причины фоновых сбоев в мобильных ОС

При сворачивании браузера или блокировке экрана мобильные операционные системы (в первую очередь Android OS) переключают вкладку в режим глубокого энергосбережения:
1. **Подавление таймеров и воркеров**: CPU-квота Web Worker снижается до минимальной, а `setTimeout`/`setInterval` зажимаются до частоты 1 Гц (раз в секунду).
2. **Buffer Underrun в Web Audio API**: Буфер опережения `lookahead = 0.35s` опустошается раньше, чем фоновый воркер успевает передать следующий такт `FractalEvent[]`.
3. **Принудительная заморозка `AudioContext`**: Звуковая карта смартфона переводит контекст в состояние `'suspended'` или `'interrupted'`.

Для решения этих проблем применяется триада механизмов фонового удерживания.

---

## 2. Решение 1: Бесшумный HTML5 `<audio>` + MediaSession API (`BackgroundAudioService`)

Web Audio API (`AudioContext`) сам по себе не регистрирует вкладку как фоновый плеер. Операционка считает сайт обычным веб-приложением. 

Подключение HTML5-элемента `<audio>` с бесшумным WAV-треком и интеграцией `navigator.mediaSession` поднимает приоритет процесса браузера до уровня **System Foreground Media Service**.

### Исходный код модуля (`src/lib/background-media-service.ts`):

```typescript
/**
 * @fileOverview Background Audio Service V1.0 — "Foreground Service Lock"
 * #ЗАЧЕМ: Предотвращение душирования процесса Chromium при сворачивании и блокировке экрана.
 */

export class BackgroundAudioService {
  private silentAudio: HTMLAudioElement | null = null;
  private wakeLock: any = null;

  /**
   * Запуск закольцованного бесшумного аудио и интеграция с медиа-шторкой ОС
   */
  public async enableSilentPlayback(): Promise<void> {
    if (this.silentAudio) return;

    // 1-секундный бесшумный WAV в Base64
    const silentWavBase64 = 'data:audio/wav;base64,UklGRjIAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';

    const audio = new Audio(silentWavBase64);
    audio.loop = true;
    audio.volume = 0.01; // Почти нуль, но активен в микшере ОС
    this.silentAudio = audio;

    // Регистрация в шторке управления медиа (MediaSession API)
    if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: 'AuraGroove Generative Suite',
        artist: 'AGV3 Audio Engine',
        album: 'Ambient Generative Stream',
      });

      navigator.mediaSession.setActionHandler('play', () => {
        window.dispatchEvent(new CustomEvent('AG_REMOTE_PLAY'));
      });

      navigator.mediaSession.setActionHandler('pause', () => {
        window.dispatchEvent(new CustomEvent('AG_REMOTE_PAUSE'));
      });
    }

    try {
      await audio.play();
      console.log('[BackgroundService] Silent HTML5 Audio lock active.');
    } catch (err) {
      console.warn('[BackgroundService] User interaction required for silent audio autoplay.');
    }
  }

  /**
   * Отключение фоновой заглушки
   */
  public disable(): void {
    if (this.silentAudio) {
      this.silentAudio.pause();
      this.silentAudio = null;
    }
  }

  /**
   * Дополнительная блокировка засыпания экрана (Screen Wake Lock API)
   */
  public async requestWakeLock(): Promise<void> {
    if (typeof navigator !== 'undefined' && 'wakeLock' in navigator) {
      try {
        this.wakeLock = await (navigator as any).wakeLock.request('screen');
      } catch (e) {}
    }
  }

  public releaseWakeLock(): void {
    if (this.wakeLock) {
      this.wakeLock.release().catch(() => {});
      this.wakeLock = null;
    }
  }
}

export const backgroundMediaService = new BackgroundAudioService();
```

---

## 3. Решение 2: Адаптивный динамический Lookahead в `AudioEngineContext`

Когда вкладка уходит в фоновый режим (`document.hidden === true`), задержка взаимодействия с интерфейсом перестает быть важной. Чтобы компенсировать редкие вызовы воркера (раз в 1–2 секунды), планировщик автоматически увеличивает окно опережения с `0.35s` до `1.80s`.

### Врезка в `src/contexts/audio-engine-context.tsx`:

```typescript
// Внутри workerRef.current.onmessage при получении 'SCORE_READY':

workerRef.current.onmessage = (e) => {
    const { type, payload } = e.data;
    if (type === 'SCORE_READY' && payload) {
        if (!isPlayingRef.current) return;

        const ctx = audioContextRef.current!;
        const now = ctx.currentTime;
        const tempo = payload.actualBpm || 75;

        // 1. Проверяем, находится ли приложение в фоновом режиме
        const isBackground = typeof document !== 'undefined' && document.hidden;

        // 2. Адаптивный выбор окна планирования
        // В фоновом режиме раздуваем буфер до 1.8с для страхования от задержек CPU
        const isHighLoad = tempo > 120 || payload.events.length > 25;
        const lookahead = isBackground ? 1.80 : (isHighLoad ? 0.55 : 0.35);
        const minTolerance = isBackground ? 0.25 : 0.05;

        let scheduleTime = nextBarTimeRef.current;

        // 3. Защита от опоздания тактов при возврате из пауз
        if (payload.barCount === 0 || scheduleTime < now + minTolerance) {
            scheduleTime = now + lookahead;
        }

        // Обновляем состояние такта (синхронно через useRef)
        barInfoRef.current = {
            currentBar: payload.barCount,
            totalBars: payload.totalBars,
            currentTrackName: payload.trackName || 'Generative Suite',
            tension: isFinite(payload.tension) ? payload.tension : 0.5
        };
        notifyBarListeners();

        // Передаем ноты на исполнение
        scheduleEvents(payload.events, scheduleTime, tempo, payload.barCount, payload.totalBars, payload.instrumentHints);
        nextBarTimeRef.current = scheduleTime + payload.barDuration;
    }
};
```

---

## 4. Решение 3: Сторожевой контроллер состояния `AudioContext` (`onstatechange`)

Мобильная ОС может принудительно приостанавливать звуковую карту во время входящих звонков, уведомлений или системных переключений аудио-фокуса (Audio Focus Shift). 

Слушатель `onstatechange` гарантирует моментальный авто-подхват при восстановлении фокуса.

### Врезка в метод `initialize()` в `src/contexts/audio-engine-context.tsx`:

```typescript
// Внутри метода initialize():

audioContextRef.current = new AudioCtx({ sampleRate: 44100 });
const context = audioContextRef.current!;

if (context.state === 'suspended') {
    await context.resume();
}

// 🛡️ СТОРОЖЕВОЙ КОНТРОЛЛЕР ФОНОВОГО СОСТОЯНИЯ:
context.onstatechange = () => {
    console.log(`[AudioEngine] Context state changed to: ${context.state}`);
    
    // Если контекст уснул, но флаг воспроизведения активен — принудительно пробуждаем
    if ((context.state === 'suspended' || (context.state as string) === 'interrupted') && isPlayingRef.current) {
        console.warn('[AudioEngine] Auto-resuming suspended AudioContext in background...');
        context.resume().catch((err) => {
            console.error('[AudioEngine] Failed to resume AudioContext automatically:', err);
        });
    }
};
```

---

## 5. Чек-лист интеграции и тестирование

1. **Включение при Play**: При клике на кнопку Play вызывается `backgroundMediaService.enableSilentPlayback()` и `backgroundMediaService.requestWakeLock()`.
2. **Отключение при Pause**: При явной остановке трека вызывать `backgroundMediaService.disable()` и `backgroundMediaService.releaseWakeLock()`.
3. **Тестирование**: 
   * Запустить трек, свернуть браузер Chrome на Android / Safari на iOS.
   * В шторке уведомлений должен появиться виджет плеера "AuraGroove Generative Suite".
   * Оставить устройство с заблокированным экраном на 15+ минут. Воспроизведение должно идти плавно, без выпадения синтезаторов и без сваливания нотного потока.
