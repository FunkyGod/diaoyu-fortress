// 小红书离线小工具构建用占位：不打包 Three.js / GLB 加载器，3D 兵模页显示静态预览图。
export interface ModelViewerHandle {
  dispose(): void;
  playAnimation(name: string): boolean;
}

export async function createModelViewer(): Promise<ModelViewerHandle> {
  throw new Error('3D interactive viewer is not included in this offline build');
}
