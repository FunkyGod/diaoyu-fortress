export interface GalleryItem {
  key: string;
  name: string;
  variant: string;
  file: string;
}

export interface EmblemItem {
  key: string;
  name: string;
  symbol: string;
  desc: string;
  file: string;
}

export interface ModelItem {
  key: string;
  name: string;
  role: string;
  desc: string;
  path?: string;
  preview?: string;
  animation?: string;
  credit?: string;
}

export interface ArtManifest {
  version: number;
  backgrounds: Record<string, string>;
  sprites: Record<string, string>;
  portraits: Record<string, string>;
  /** 三阶觉醒立绘（unit_* → 256 WebP） */
  tierSprites: Record<string, string>;
  /** Boss 阶段立绘：enraged（暴怒）/ defeated（折鞭） */
  bossPhases: Record<string, string>;
  /** 象征徽章 */
  emblems: EmblemItem[];
  gallery: {
    units: GalleryItem[];
    enemies: GalleryItem[];
  };
  models: ModelItem[];
}

const EMPTY_MANIFEST: ArtManifest = {
  version: 1,
  backgrounds: {},
  sprites: {},
  portraits: {},
  tierSprites: {},
  bossPhases: {},
  emblems: [],
  gallery: { units: [], enemies: [] },
  models: [],
};

export function assetUrl(path: string): string {
  if (!path) return '';
  if (/^(data:|blob:|https?:)/.test(path)) return path;
  return new URL(path.replace(/^\.?\//, ''), document.baseURI).href;
}

function loadImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

/**
 * 资源管理器：所有原画都来自可选的 manifest.json。
 * 缺图不会阻塞游戏，渲染器会自动回退到程序化 Q 版绘制或旧版立绘。
 */
export class AssetStore {
  manifest: ArtManifest = EMPTY_MANIFEST;
  backgrounds = new Map<string, HTMLImageElement>();
  sprites = new Map<string, HTMLImageElement>();
  portraits = new Map<string, HTMLImageElement>();
  tierSprites = new Map<string, HTMLImageElement>();
  bossPhases = new Map<string, HTMLImageElement>();
  files = new Map<string, HTMLImageElement>();
  private filePromises = new Map<string, Promise<HTMLImageElement | null>>();

  async load(onProgress?: (loaded: number, total: number, label: string) => void): Promise<void> {
    try {
      const res = await fetch(assetUrl('assets/art/manifest.json'), { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as Partial<ArtManifest>;
        const emblems = Array.isArray(data.emblems)
          ? data.emblems.filter((e): e is EmblemItem => !!e && typeof e === 'object' && typeof (e as EmblemItem).file === 'string' && !!(e as EmblemItem).file)
          : [];
        this.manifest = {
          version: data.version ?? 1,
          backgrounds: data.backgrounds ?? {},
          sprites: data.sprites ?? {},
          portraits: data.portraits ?? {},
          tierSprites: data.tierSprites ?? {},
          bossPhases: data.bossPhases ?? {},
          emblems,
          gallery: {
            units: data.gallery?.units ?? [],
            enemies: data.gallery?.enemies ?? [],
          },
          models: data.models ?? [],
        };
      }
    } catch {
      this.manifest = EMPTY_MANIFEST;
    }

    const jobs: { label: string; run: () => Promise<void> }[] = [];

    for (const [key, path] of Object.entries(this.manifest.backgrounds)) {
      jobs.push({
        label: `背景:${key}`,
        run: async () => {
          const img = await loadImage(assetUrl(path));
          if (img) this.backgrounds.set(key, img);
        },
      });
    }
    for (const [key, path] of Object.entries(this.manifest.sprites)) {
      jobs.push({
        label: `立绘:${key}`,
        run: async () => {
          const img = await loadImage(assetUrl(path));
          if (img) this.sprites.set(key, img);
        },
      });
    }
    for (const [key, path] of Object.entries(this.manifest.portraits)) {
      jobs.push({
        label: `头像:${key}`,
        run: async () => {
          const img = await loadImage(assetUrl(path));
          if (img) this.portraits.set(key, img);
        },
      });
    }
    for (const [key, path] of Object.entries(this.manifest.tierSprites)) {
      jobs.push({
        label: `三阶:${key}`,
        run: async () => {
          const img = await loadImage(assetUrl(path));
          if (img) this.tierSprites.set(key, img);
        },
      });
    }
    for (const [key, path] of Object.entries(this.manifest.bossPhases)) {
      jobs.push({
        label: `Boss阶段:${key}`,
        run: async () => {
          const img = await loadImage(assetUrl(path));
          if (img) this.bossPhases.set(key, img);
        },
      });
    }
    const galleryFiles = new Set<string>();
    for (const item of [...this.manifest.gallery.units, ...this.manifest.gallery.enemies]) {
      if (item.file) galleryFiles.add(item.file);
    }
    for (const item of this.manifest.emblems) {
      if (item.file) galleryFiles.add(item.file);
    }
    for (const item of this.manifest.models) {
      if (item.preview) galleryFiles.add(item.preview);
    }
    for (const path of galleryFiles) {
      jobs.push({
        label: `图鉴:${path.split('/').pop()}`,
        run: async () => {
          const img = await loadImage(assetUrl(path));
          if (img) this.files.set(path, img);
        },
      });
    }

    let done = 0;
    const total = Math.max(1, jobs.length);
    await Promise.all(
      jobs.map(async (job) => {
        try {
          await job.run();
        } catch {
          /* 单张图片失败不影响其它资源 */
        }
        done += 1;
        onProgress?.(done, total, job.label);
      }),
    );
    onProgress?.(total, total, '准备就绪');
  }

  bg(key: string): HTMLImageElement | null {
    return this.backgrounds.get(key) ?? null;
  }

  sprite(key: string): HTMLImageElement | null {
    return this.sprites.get(key) ?? null;
  }

  /** 三阶觉醒立绘；没有时调用方回退到普通精灵。 */
  tierSprite(key: string): HTMLImageElement | null {
    return this.tierSprites.get(key) ?? null;
  }

  /** Boss 阶段立绘：enraged / defeated。 */
  bossPhase(name: string): HTMLImageElement | null {
    return this.bossPhases.get(name) ?? null;
  }

  portrait(key: string): HTMLImageElement | null {
    return this.portraits.get(key) ?? this.sprites.get(key) ?? null;
  }

  galleryFile(path: string): HTMLImageElement | null {
    return this.files.get(path) ?? null;
  }

  /** 按需懒加载图片，供 3D 模型预览等后置资源使用。 */
  async lazyFile(path: string): Promise<HTMLImageElement | null> {
    if (this.files.has(path)) return this.files.get(path)!;
    if (this.filePromises.has(path)) return this.filePromises.get(path)!;
    const p = loadImage(assetUrl(path)).then((img) => {
      if (img) this.files.set(path, img);
      return img;
    });
    this.filePromises.set(path, p);
    return p;
  }
}
