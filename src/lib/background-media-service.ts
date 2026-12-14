/**
 * @fileOverview Background Audio Service V1.2 — "Resource Recovery Protocol"
 * #ЗАЧЕМ: Предотвращение душирования процесса Chromium и очистка системных ресурсов.
 * #ЧТО: ПЛАН №3805 (Этап 2) — Добавлена очистка MediaSession обработчиков.
 */

export class BackgroundAudioService {
  private silentAudio: HTMLAudioElement | null = null;
  private wakeLock: any = null;

  /**
   * Запуск закольцованного бесшумного аудио и интеграция с медиа-шторкой ОС
   */
  public async enableSilentPlayback(): Promise<void> {
    if (typeof window === 'undefined') return;
    if (this.silentAudio) return;

    // 1-секундный бесшумный WAV в Base64
    const silentWavBase64 = 'data:audio/wav;base64,UklGRjIAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';

    const audio = new Audio(silentWavBase64);
    audio.loop = true;
    audio.volume = 0.01; // Почти нуль, но активен в микшере ОС
    this.silentAudio = audio;

    // Регистрация в шторке управления медиа (MediaSession API)
    if ('mediaSession' in navigator) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: 'AuraGroove Generative Suite',
        artist: 'AGV3 Audio Engine',
        album: 'Infinite Take Orchestra',
        artwork: [
          { src: '/assets/cover/cover96.jpg', sizes: '96x96', type: 'image/jpeg' },
          { src: '/assets/cover/cover512.jpg', sizes: '512x512', type: 'image/jpeg' },
        ]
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
   * Отключение фоновой заглушки и очистка обработчиков
   */
  public disable(): void {
    if (this.silentAudio) {
      this.silentAudio.pause();
      this.silentAudio = null;
    }
    this.cleanupHandlers();
  }

  /**
   * #ЗАЧЕМ: ПЛАН №3805. Явное обнуление системных обработчиков медиа.
   */
  private cleanupHandlers(): void {
    if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
      const actions: MediaSessionAction[] = ['play', 'pause', 'stop', 'nexttrack', 'previoustrack'];
      actions.forEach(action => {
        try {
          navigator.mediaSession.setActionHandler(action, null);
        } catch (e) {}
      });
      console.log('[BackgroundService] MediaSession handlers cleared.');
    }
  }

  /**
   * Дополнительная блокировка засыпания экрана (Screen Wake Lock API)
   */
  public async requestWakeLock(): Promise<void> {
    if (typeof navigator !== 'undefined' && 'wakeLock' in navigator) {
      try {
        this.wakeLock = await (navigator as any).wakeLock.request('screen');
        console.log('[BackgroundService] WakeLock active.');
      } catch (e) {}
    }
  }

  public releaseWakeLock(): void {
    if (this.wakeLock) {
      this.wakeLock.release().catch(() => {});
      this.wakeLock = null;
      console.log('[BackgroundService] WakeLock released.');
    }
  }
}

export const backgroundMediaService = new BackgroundAudioService();
