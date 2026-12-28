import { GameApp } from './app';

function boot(): void {
  try {
    new GameApp();
  } catch (err) {
    console.error('[钓鱼城] 启动失败', err);
    const text = document.getElementById('loading-text');
    if (text) text.textContent = '启动遇到问题，请刷新页面重试。';
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}

// 生产环境注册离线缓存，让“钓鱼城”可以像 App 一样安装并在断网时继续守城。
if (import.meta.env.PROD && 'serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      /* 离线缓存不可用不影响游戏 */
    });
  });
}
