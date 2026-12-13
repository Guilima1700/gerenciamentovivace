interface CloudflareEnv {
  EVIDENCIAS: {
    get(key: string): Promise<{ body: ReadableStream<Uint8Array> } | null>;
  };
}
