/**
 * @fileOverview Background Audio Service V1.3 — "Persistence Protocol"
 * #ЗАЧЕМ: Предотвращение блокировки автовоспроизведения при переходах.
 */

export class BackgroundAudioService {
  private silentAudio: HTMLAudioElement | null = null;
  private wakeLock: any = null;

  /**
   * Запуск закольцованного бесшумного аудио и интеграция с медиа-шторкой ОС
   */
  public async enableSilentPlayback(): Promise<void> {
    if (typeof window === 'undefined') return;
    
    // Если аудио уже создано, просто пытаемся убедиться, что оно играет
    if (this.silentAudio) {
        try {
            if (this.silentAudio.paused) await this.silentAudio.play();
        } catch (e) {}
        return;
    }

    // 1-секундный бесшумный WAV в Base64
    const silentWavBase64 = 'data:audio/wav;base64,UklGRjIAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';

    const audio = new Audio(silentWavBase64);
    audio.loop = true;
    audio.volume = 0.01; 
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
      
      navigator.mediaSession.setActionHandler('stop', () => {
        window.dispatchEvent(new CustomEvent('AG_REMOTE_STOP'));
      });
    }

    try {
      await audio.play();
      console.log('[BackgroundService] Silent HTML5 Audio lock active.');
    } catch (err) {
      console.warn('[BackgroundService] User interaction required for silent audio autoplay.');
      // Не обнуляем silentAudio, чтобы попытаться запустить его при следующем жесте
    }
  }

  /**
   * Остановка воспроизведения без удаления объекта и обработчиков
   */
  public disable(): void {
    if (this.silentAudio) {
      this.silentAudio.pause();
    }
  }

  /**
   * Полная очистка ресурсов (только при закрытии приложения)
   */
  public terminate(): void {
      this.disable();
      this.silentAudio = null;
      if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
          const actions: MediaSessionAction[] = ['play', 'pause', 'stop', 'nexttrack', 'previoustrack'];
          actions.forEach(action => {
              try { navigator.mediaSession.setActionHandler(action, null); } catch (e) {}
          });
      }
  }

  public async requestWakeLock(): Promise<void> {
    if (typeof navigator !== 'undefined' && 'wakeLock' in navigator) {
      try {
        if (!this.wakeLock) {
            this.wakeLock = await (navigator as any).wakeLock.request('screen');
        }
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
