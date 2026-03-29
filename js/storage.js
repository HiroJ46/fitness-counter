// storage.js -- LocalStorageでの設定保存・読み込み

const Storage = {
  KEY: 'fitness-counter-settings',

  defaultSettings: {
    targetCount: 20,
    interval: 2.0,
    presetId: 'ryusei'
  },

  load() {
    try {
      const saved = localStorage.getItem(this.KEY);
      if (saved) {
        return { ...this.defaultSettings, ...JSON.parse(saved) };
      }
    } catch (e) {
      // ignore
    }
    return { ...this.defaultSettings };
  },

  save(settings) {
    try {
      localStorage.setItem(this.KEY, JSON.stringify(settings));
    } catch (e) {
      // ignore
    }
  }
};
