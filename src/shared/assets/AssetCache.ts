export class AssetCache {
  private images = new Map<string, HTMLImageElement>();
  private inFlight = new Map<string, Promise<HTMLImageElement | null>>();
  private failedKeys = new Set<string>();
  private objectUrls = new Map<string, string>();

  getImage(key: string): HTMLImageElement | null {
    return this.images.get(key) ?? null;
  }

  setImage(key: string, image: HTMLImageElement): void {
    this.failedKeys.delete(key);
    this.images.set(key, image);
  }

  hasFailed(key: string): boolean {
    return this.failedKeys.has(key);
  }

  markFailed(key: string): void {
    this.failedKeys.add(key);
  }

  getInFlight(key: string): Promise<HTMLImageElement | null> | undefined {
    return this.inFlight.get(key);
  }

  setInFlight(key: string, promise: Promise<HTMLImageElement | null>): void {
    this.inFlight.set(key, promise);
  }

  clearInFlight(key: string): void {
    this.inFlight.delete(key);
  }

  registerObjectUrl(assetId: string, url: string): void {
    const prev = this.objectUrls.get(assetId);
    if (prev && prev !== url && prev.startsWith('blob:')) {
      try {
        URL.revokeObjectURL(prev);
      } catch {
        // Ignore non-browser environments
      }
    }
    this.objectUrls.set(assetId, url);
  }

  getObjectUrl(assetId: string): string | undefined {
    return this.objectUrls.get(assetId);
  }

  invalidate(keyPrefixOrExact: string): void {
    for (const key of Array.from(this.images.keys())) {
      if (key === keyPrefixOrExact || key.startsWith(keyPrefixOrExact)) {
        this.images.delete(key);
      }
    }
    for (const key of Array.from(this.failedKeys.values())) {
      if (key === keyPrefixOrExact || key.startsWith(keyPrefixOrExact)) {
        this.failedKeys.delete(key);
      }
    }
    for (const [assetId, url] of Array.from(this.objectUrls.entries())) {
      if (assetId === keyPrefixOrExact || assetId.startsWith(keyPrefixOrExact)) {
        if (url.startsWith('blob:')) {
          try {
            URL.revokeObjectURL(url);
          } catch {
            // Ignore non-browser environments
          }
        }
        this.objectUrls.delete(assetId);
      }
    }
  }

  clear(): void {
    for (const url of this.objectUrls.values()) {
      if (url.startsWith('blob:')) {
        try {
          URL.revokeObjectURL(url);
        } catch {
          // Ignore
        }
      }
    }
    this.objectUrls.clear();
    this.images.clear();
    this.inFlight.clear();
    this.failedKeys.clear();
  }
}
