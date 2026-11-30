declare module "@jellyfin/libass-wasm" {
  type SubtitlesOctopusOptions = {
    video: HTMLVideoElement;
    subContent: string;
    fonts: string[];
    fallbackFont: string;
    workerUrl: string;
    legacyWorkerUrl: string;
    renderMode: "wasm-blend";
    dropAllAnimations: false;
    libassMemoryLimit: number;
    libassGlyphLimit: number;
    maxRenderHeight: number;
    onReady: () => void;
    onError: (error?: unknown) => void;
  };

  export default class SubtitlesOctopus {
    constructor(options: SubtitlesOctopusOptions);
    dispose(): void;
  }
}
