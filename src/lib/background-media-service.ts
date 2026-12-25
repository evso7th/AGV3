/**
 * @fileOverview Background Audio Service V1.3 — "Persistence Protocol"
 * #ЗАЧЕМ: Предотвращение блокировки автовоспроизведения при переходах.
 */

export function createSilentWavBuffer(durationSec: number = 1, sampleRate: number = 44100): ArrayBuffer {
  const numChannels = 1;
  const bitsPerSample = 16;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const byteRate = sampleRate * blockAlign;
  const numSamples = Math.max(1, Math.round(sampleRate * durationSec));
  const dataSize = numSamples * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeAscii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) {
      view.setUint8(offset + i, text.charCodeAt(i));
    }
  };

  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM fmt chunk size
  view.setUint16(20, 1, true);  // Linear PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeAscii(36, 'data');
  view.setUint32(40, dataSize, true);

  return buffer;
}

export class BackgroundAudioService {
  private silentAudio: HTMLAudioElement | null = null;
  private silentAudioUrl: string | null = null;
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

    // Валидный 1-секундный бесшумный WAV (44.1 кГц, 16-бит, моно PCM)
    const wavBuffer = createSilentWavBuffer(1, 44100);
    const wavBlob = new Blob([wavBuffer], { type: 'audio/wav' });
    this.silentAudioUrl = URL.createObjectURL(wavBlob);

    const audio = new Audio(this.silentAudioUrl);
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
      if (this.silentAudio) {
        this.silentAudio.src = '';
        this.silentAudio = null;
      }
      if (this.silentAudioUrl) {
        URL.revokeObjectURL(this.silentAudioUrl);
        this.silentAudioUrl = null;
      }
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
