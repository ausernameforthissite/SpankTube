import shaka from "shaka-player/dist/shaka-player.compiled.js";
import { AssSubtitleRenderer } from "./AssSubtitleRenderer";

export class SubtitleDisplayer extends shaka.text.UITextDisplayer {
  private readonly ass: AssSubtitleRenderer | null;

  constructor(video: HTMLVideoElement, container: HTMLElement | null, player?: shaka.Player,
    ensureAccessToken?: () => Promise<string>, onError?: (reason: unknown) => void, mediaBaseUrl?: string) {
    super(video, container);
    this.ass = container && player && ensureAccessToken && onError && mediaBaseUrl !== undefined
      ? new AssSubtitleRenderer(video, container, player, ensureAccessToken, onError, mediaBaseUrl) : null;
    this.ass?.sync();
  }

  append(cues: shaka.text.Cue[]) {
    for (const cue of cues) {
      if (/<\/?[a-z][^>]*>/i.test(cue.payload)) shaka.text.Cue.parseCuePayload(cue);
    }
    super.append(cues);
  }

  setTextVisibility(on: boolean) {
    super.setTextVisibility(on);
    this.ass?.sync();
  }

  destroy() {
    this.ass?.destroy();
    return super.destroy();
  }
}
