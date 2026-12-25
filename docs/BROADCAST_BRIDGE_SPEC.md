# Technical Specification: Broadcast Bridge (Legacy/Archived)

## 1. Context
The Broadcast Bridge was developed for AuraGroove V2 to solve the problem of background audio termination by mobile operating systems (iOS/Android). Mobile browsers often throttle or suspend the `AudioContext` when a tab is minimized or the screen is locked, unless an active `HTMLMediaElement` (like `<audio>`) is playing.

## 2. Mechanism (The "Media Bridge" Pattern)
1. **Source**: A `MediaStreamAudioDestinationNode` is connected to the end of the Web Audio API signal chain (after the Master Limiter).
2. **Bridge**: The `stream` from this node is passed to a hidden `HTMLAudioElement.srcObject`.
3. **Output**: The browser treats the session as a standard media playback (standard audio file/stream), which grants the tab "Foreground Media Service" priority.
4. **Side Effect**: This allows the integration of the `MediaSession API` for lock-screen controls and prevents the OS from putting the process to sleep.

## 3. Discontinuation Rationale (V17.40)
The bridge was moved to "Legacy" status for the following reasons:
* **Double Buffering**: Passing audio through a MediaStream into an Audio element adds a second buffer layer, significantly increasing latency and the risk of jitter (stuttering).
* **Resampling Overhead**: Mobile browsers often perform redundant resampling during this transition, consuming extra CPU.
* **Engine Optimization**: After the "Heartbeat Integrity" hotfix (V1.7.21), the music engine's CPU usage dropped by 90%, making direct Web Audio playback stable even on low-end devices.
* **Silent Anchor Alternative**: A "Silent Anchor" (playing a looped 1s silent WAV via a separate `<audio>` tag) provides the same OS priority and MediaSession integration without hijacking the primary high-fidelity signal path.

## 4. Implementation Details
The code remains in `src/lib/broadcast-engine.ts` in a commented state for historical reference or emergency fallback.
