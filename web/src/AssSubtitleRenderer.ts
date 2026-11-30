import SubtitlesOctopus from "@jellyfin/libass-wasm";
import type shaka from "shaka-player/dist/shaka-player.compiled.js";

type SubtitleSource = { assUrl: string; fontsUrl: string | null };

export class AssSubtitleRenderer {
  private readonly player: shaka.Player;
  private readonly video: HTMLVideoElement;
  private readonly container: HTMLElement;
  private readonly ensureAccessToken: () => Promise<string>;
  private readonly onError: (reason: unknown) => void;
  private readonly mediaOrigin: string;
  private renderer: SubtitlesOctopus | null = null;
  private fontUrls: string[] = [];
  private activeUrl: string | null = null;
  private generation = 0;

  constructor(video: HTMLVideoElement, container: HTMLElement, player: shaka.Player,
    ensureAccessToken: () => Promise<string>, onError: (reason: unknown) => void, mediaBaseUrl: string) {
    this.video = video;
    this.container = container;
    this.player = player;
    this.ensureAccessToken = ensureAccessToken;
    this.onError = onError;
    this.mediaOrigin = new URL(mediaBaseUrl || window.location.href, window.location.href).origin;
    player.addEventListener("trackschanged", this.sync);
    player.addEventListener("textchanged", this.sync);
    player.addEventListener("texttrackvisibility", this.sync);
    player.addEventListener("unloading", this.reset);
  }

  sync = () => {
    const track = this.player.isTextTrackVisible()
      ? this.player.getTextTracks().find(candidate => candidate.active) : undefined;
    const source = track ? this.locate(track) : null;
    if (source?.assUrl === this.activeUrl) return;
    this.reset();
    if (!source) return;
    const generation = this.generation;
    this.activeUrl = source.assUrl;
    void this.load(source, generation);
  };

  private locate(track: shaka.extern.TextTrack): SubtitleSource | null {
    const manifest = this.player.getManifest();
    const stream = manifest?.textStreams.find(candidate => candidate.originalId === track.originalTextId);
    if (!stream) return null;
    if (!stream.segmentIndex) stream.createSegmentIndex();
    const reference = stream.segmentIndex?.get(0);
    const uri = reference?.getUris()[0];
    if (!uri) return null;
    const url = new URL(uri, window.location.href);
    if (url.origin !== this.mediaOrigin) return null;
    if (url.pathname.endsWith(".vtt")) {
      url.pathname = `${url.pathname.slice(0, -4)}.ass`;
      const fonts = new URL(url);
      fonts.pathname = fonts.pathname.replace(/subtitle-\d+\.ass$/, "fonts.json");
      return { assUrl: url.toString(), fontsUrl: fonts.toString() };
    }
    return null;
  }

  private async load(source: SubtitleSource, generation: number) {
    const fontUrls: string[] = [];
    try {
      const response = await this.fetch(source.assUrl);
      if (response.status === 404) {
        if (generation === this.generation) this.reset();
        return;
      }
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const content = await response.text();
      if (source.fontsUrl) {
        const fontsResponse = await this.fetch(source.fontsUrl);
        if (!fontsResponse.ok && fontsResponse.status !== 404) throw new Error(`HTTP ${fontsResponse.status}`);
        const fonts = fontsResponse.ok ? await fontsResponse.json() as unknown : [];
        if (!Array.isArray(fonts) || fonts.some(font => typeof font !== "string" || !/^font-\d+\.bin$/.test(font))) {
          throw new Error("Некорректный список встроенных шрифтов");
        }
        for (const font of fonts) {
          const fontResponse = await this.fetch(new URL(font, source.assUrl).toString());
          if (!fontResponse.ok) throw new Error(`HTTP ${fontResponse.status}`);
          fontUrls.push(URL.createObjectURL(new Blob([await fontResponse.arrayBuffer()], { type: "font/ttf" })));
        }
      }
      if (generation !== this.generation) {
        for (const url of fontUrls) URL.revokeObjectURL(url);
        return;
      }
      this.fontUrls = fontUrls;
      this.renderer = new SubtitlesOctopus({
        video: this.video,
        subContent: content,
        fonts: [...fontUrls, "/fonts/NotoSansCJKjp-Regular.otf", "/fonts/NotoSansThai-Regular.woff2"],
        fallbackFont: "/libass/default.woff2",
        workerUrl: "/libass/subtitles-octopus-worker.js",
        legacyWorkerUrl: "/libass/subtitles-octopus-worker-legacy.js",
        renderMode: "wasm-blend",
        dropAllAnimations: false,
        libassMemoryLimit: 40,
        libassGlyphLimit: 40,
        maxRenderHeight: 2160,
        onReady: () => {
          if (generation === this.generation) this.container.classList.add("ass-subtitles-active");
        },
        onError: reason => {
          if (generation !== this.generation) return;
          this.reset();
          this.onError(reason || new Error("libass не смог отобразить субтитры"));
        },
      });
    } catch (reason) {
      for (const url of fontUrls) URL.revokeObjectURL(url);
      if (generation === this.generation) {
        this.reset();
        this.onError(reason);
      }
    }
  }

  private async fetch(url: string): Promise<Response> {
    const token = await this.ensureAccessToken();
    return fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  }

  private reset = () => {
    this.generation++;
    this.activeUrl = null;
    this.container.classList.remove("ass-subtitles-active");
    const renderer = this.renderer;
    this.renderer = null;
    if (renderer) renderer.dispose();
    for (const url of this.fontUrls) URL.revokeObjectURL(url);
    this.fontUrls = [];
  };

  destroy() {
    this.player.removeEventListener("trackschanged", this.sync);
    this.player.removeEventListener("textchanged", this.sync);
    this.player.removeEventListener("texttrackvisibility", this.sync);
    this.player.removeEventListener("unloading", this.reset);
    this.reset();
  }
}
