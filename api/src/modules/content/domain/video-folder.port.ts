/** A folder with the videos to import. It is chosen each time, so it is not injected. */
export interface VideoFolder {
  /** Names of the MP4 files, without subfolders. */
  list(): Promise<string[]>;
  sizeOf(name: string): Promise<number>;
  read(name: string): Promise<Uint8Array>;
}
