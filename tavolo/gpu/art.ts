// The table's textures: asks artWorker.ts to paint them and uploads each one as it arrives.
import { COIN_DENOMS, NOTE_DENOMS } from './poses';

export type ArtName = 'relief' | 'metal' | 'paper' | 'felt';
export interface ArtRequest { font: string; felt: string }
export type ArtReply = { name: ArtName; layer: number; mips: Uint8Array<ArrayBuffer>[] } | { done: true } | { error: string };
export type Art = Record<ArtName, GPUTexture>;

const mipCount = (side: number) => Math.log2(side) - 1; // down to 4 px

/** Rejects when the painting fails; `signal` stops it (the game was left meanwhile). */
export function paintArt(dev: GPUDevice, signal: AbortSignal): Promise<Art> {
  const texture = (w: number, h: number, layers: number, format: GPUTextureFormat) => dev.createTexture({
    size: [w, h, layers], format, mipLevelCount: mipCount(Math.min(w, h)), usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  });
  const art: Art = {
    relief: texture(512, 512, COIN_DENOMS.length * 2, 'rgba8unorm'),
    metal: texture(512, 512, COIN_DENOMS.length * 2, 'rgba8unorm-srgb'),
    paper: texture(1024, 512, NOTE_DENOMS.length * 2, 'rgba8unorm-srgb'),
    felt: texture(1024, 1024, 1, 'rgba8unorm'),
  };
  return new Promise<Art>((resolve, reject) => {
    const worker = new Worker(new URL('./artWorker.ts', import.meta.url), { type: 'module' });
    const end = (finish: () => void) => { worker.terminate(); signal.removeEventListener('abort', stop); finish(); };
    const fail = (why: string) => end(() => reject(new Error(why)));
    const stop = () => fail('stopped');
    signal.addEventListener('abort', stop);
    if (signal.aborted) { stop(); return; }
    worker.onerror = e => fail(e.message || 'worker');
    worker.onmessage = ({ data }: MessageEvent<ArtReply>) => {
      if ('done' in data) { end(() => resolve(art)); return; }
      if ('error' in data) { fail(data.error); return; }
      const to = art[data.name];
      data.mips.forEach((bytes, mipLevel) => {
        const w = to.width >> mipLevel, h = to.height >> mipLevel;
        dev.queue.writeTexture({ texture: to, mipLevel, origin: [0, 0, data.layer] }, bytes, { bytesPerRow: w * 4 }, [w, h]);
      });
    };
    const asset = (path: string) => new URL(import.meta.env.BASE_URL + path, location.href).href;
    const request: ArtRequest = { font: asset('fonts/figtree-latin.woff2'), felt: asset('textures/felt-grain-4x.png') };
    worker.postMessage(request);
  });
}
