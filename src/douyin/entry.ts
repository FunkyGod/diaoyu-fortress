import { GameEngine } from '../game/engine';
import { BattleRenderer } from '../game/renderer';
import { AssetStore, assetUrl } from '../game/assets';
import * as config from '../game/config';

const api = {
  GameEngine,
  BattleRenderer,
  AssetStore,
  assetUrl,
  config,
  unitUpgradeCost: config.unitUpgradeCost,
  sellValue: config.sellValue,
  unitStats: config.unitStats,
};

(window as unknown as { __DIAOYU_DY__: typeof api }).__DIAOYU_DY__ = api;
