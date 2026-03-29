// settings.js -- 設定管理

const Settings = {
  current: null,

  init() {
    this.current = Storage.load();
  },

  get(key) {
    return this.current[key];
  },

  set(key, value) {
    this.current[key] = value;
    Storage.save(this.current);
  },

  getAll() {
    return { ...this.current };
  }
};
