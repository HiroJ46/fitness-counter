// app.js -- アプリのメイン制御

const app = {
  autoCounter: null,
  tapCounter: null,
  wakeLock: null,
  voiceReady: false,

  init() {
    Settings.init();
    Voice.init();

    this.autoCounter = new Counter();
    this.tapCounter = new Counter();

    this.autoCounter.onCount = (count) => {
      this.updateAutoDisplay(count);
      Voice.speak(count, Settings.getAll());
    };
    this.autoCounter.onGoalReached = () => {
      this.onAutoGoalReached();
    };

    this.tapCounter.onCount = (count) => {
      this.updateTapDisplay(count);
      Voice.speak(count, Settings.getAll());
    };
    this.tapCounter.onGoalReached = () => {
      this.onTapGoalReached();
    };

    Voice.onLoadProgress = (loaded, total) => {
      this.updateLoadingProgress(loaded, total);
    };

    this.updateSettingsDisplay();
    this.populateVoiceList();
  },

  // === 音声プリロード ===
  async loadVoice() {
    if (this.voiceReady) return;

    const settings = Settings.getAll();
    this.showLoading(true);

    try {
      await Voice.preloadPreset(settings.presetId, settings.targetCount);

      // 全部揃ったか確認
      const preset = Voice.getPreset(settings.presetId);
      const cache = Voice.audioCache[preset.id] || {};
      const maxCount = Math.min(settings.targetCount || 20, 20);
      const missing = [];
      for (let i = 1; i <= maxCount; i++) {
        if (!cache['num_' + i]) missing.push(i);
      }

      if (missing.length > 0) {
        alert('以下の番号の音声を取得できませんでした: ' + missing.join(', ') + '\nもう一度試すには、戻ってからやり直してください。');
      } else {
        this.voiceReady = true;
      }
    } catch (e) {
      console.error('Voice load failed:', e);
      alert('音声の読み込みに失敗しました。インターネット接続を確認してやり直してください。');
    }

    this.showLoading(false);
  },

  showLoading(show) {
    const el = document.getElementById('loading-overlay');
    if (show) {
      el.classList.add('visible');
    } else {
      el.classList.remove('visible');
    }
  },

  updateLoadingProgress(loaded, total) {
    const el = document.getElementById('loading-text');
    const pct = Math.round((loaded / total) * 100);
    el.textContent = '音声を準備中... ' + pct + '%（' + loaded + '/' + total + '）';
  },

  // === 画面切り替え ===
  showScreen(name) {
    if (this.autoCounter.isRunning) {
      this.autoCounter.stop();
      this.updateAutoStartButton(false);
    }

    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    document.getElementById('screen-' + name).classList.add('active');

    if (name === 'auto' || name === 'tap') {
      this.requestWakeLock();
      this.updateTargetDisplays();
      if (!this.voiceReady) {
        this.loadVoice();
      }
    } else {
      this.releaseWakeLock();
    }

    if (name === 'settings') {
      this.updateSettingsDisplay();
      this.populateVoiceList();
    }
  },

  // === 自動カウント ===
  toggleAuto() {
    if (!this.voiceReady) return;

    if (this.autoCounter.isRunning) {
      this.autoCounter.stop();
      this.updateAutoStartButton(false);
    } else {
      this.autoCounter.targetCount = Settings.get('targetCount');
      this.autoCounter.start(Settings.get('interval'));
      this.updateAutoStartButton(true);
    }
  },

  resetAuto() {
    this.autoCounter.reset();
    this.updateAutoStartButton(false);
    document.getElementById('auto-count').textContent = '0';
    document.getElementById('auto-count').classList.remove('pulse');
    this.updateAutoProgress(0);
    document.querySelector('.count-screen').classList.remove('goal-reached');
  },

  updateAutoDisplay(count) {
    const el = document.getElementById('auto-count');
    el.textContent = count;
    el.classList.add('pulse');
    setTimeout(() => el.classList.remove('pulse'), 150);
    this.updateAutoProgress(count);
  },

  updateAutoProgress(count) {
    const target = Settings.get('targetCount');
    const container = document.getElementById('auto-progress-container');
    const bar = document.getElementById('auto-progress');

    if (target > 0) {
      container.classList.add('visible');
      bar.style.width = Math.min((count / target) * 100, 100) + '%';
    } else {
      container.classList.remove('visible');
    }
  },

  updateAutoStartButton(running) {
    const btn = document.getElementById('auto-start-btn');
    btn.textContent = running ? 'STOP' : 'START';
    btn.classList.toggle('running', running);
  },

  onAutoGoalReached() {
    this.updateAutoStartButton(false);
    document.querySelector('.count-screen').classList.add('goal-reached');
  },

  // === タップカウント ===
  handleTap() {
    if (!this.voiceReady) return;
    this.tapCounter.targetCount = Settings.get('targetCount');
    this.tapCounter.increment();
  },

  resetTap(event) {
    if (event) event.stopPropagation();
    this.tapCounter.reset();
    document.getElementById('tap-count').textContent = '0';
    document.getElementById('tap-count').classList.remove('pulse');
    document.querySelector('.tap-area').classList.remove('goal-reached');
  },

  updateTapDisplay(count) {
    const el = document.getElementById('tap-count');
    el.textContent = count;
    el.classList.add('pulse');
    setTimeout(() => el.classList.remove('pulse'), 150);
  },

  onTapGoalReached() {
    document.querySelector('.tap-area').classList.add('goal-reached');
  },

  // === 目標表示 ===
  updateTargetDisplays() {
    const target = Settings.get('targetCount');
    const text = target > 0 ? '目標: ' + target + '回' : '';
    document.getElementById('auto-target-display').textContent = text;
    document.getElementById('tap-target-display').textContent = text;
  },

  // === 設定 ===
  adjustSetting(key, delta) {
    let value = Settings.get(key) + delta;

    switch (key) {
      case 'targetCount':
        value = Math.max(0, Math.round(value));
        break;
      case 'interval':
        value = Math.max(0.5, Math.min(10, Math.round(value * 10) / 10));
        break;
    }

    Settings.set(key, value);
    this.updateSettingsDisplay();

    if (key === 'targetCount') {
      this.voiceReady = false;
      Voice.clearCache();
    }
  },

  updateSettingsDisplay() {
    document.getElementById('setting-target').textContent = Settings.get('targetCount');
    document.getElementById('setting-interval').textContent = Settings.get('interval').toFixed(1);
  },

  // === 声パターン一覧 ===
  populateVoiceList() {
    const container = document.getElementById('voice-pattern-list');
    const currentPreset = Settings.get('presetId');
    container.innerHTML = '';

    Voice.presets.forEach(preset => {
      const btn = document.createElement('div');
      btn.className = 'voice-pattern-btn' + (preset.id === currentPreset ? ' selected' : '');

      btn.innerHTML =
        '<span class="voice-pattern-icon">' + preset.icon + '</span>' +
        '<div class="voice-pattern-info">' +
          '<span class="voice-pattern-name">' + preset.name + '</span>' +
          '<span class="voice-pattern-detail">' + preset.desc + '</span>' +
        '</div>';

      // 試聴ボタン
      const playBtn = document.createElement('button');
      playBtn.className = 'voice-pattern-play';
      playBtn.textContent = '試聴';
      playBtn.onclick = (e) => {
        e.stopPropagation();
        this.previewVoice(preset, playBtn);
      };
      btn.appendChild(playBtn);

      // 選択
      btn.onclick = () => {
        Settings.set('presetId', preset.id);
        this.voiceReady = false;
        Voice.clearCache();
        this.populateVoiceList();
      };

      container.appendChild(btn);
    });
  },

  // 試聴（1つだけAPIから取得して再生）
  async previewVoice(preset, btn) {
    btn.textContent = '準備中...';
    btn.disabled = true;

    const audio = await Voice.fetchAndLoadAudio('さん', preset.speakerId);
    if (audio) {
      audio.play().catch(e => console.warn('Preview play error:', e));
      // 再生終了を待つ
      await new Promise(resolve => {
        audio.onended = resolve;
        setTimeout(resolve, 3000);
      });
    } else {
      console.warn('Preview: no audio returned');
    }

    btn.textContent = '試聴';
    btn.disabled = false;
  },

  // 音声テスト（1〜3を順番に再生）
  async testVoice() {
    const btn = document.querySelector('.btn-test');
    btn.textContent = '準備中...';
    btn.disabled = true;

    const preset = Voice.getPreset(Settings.get('presetId'));
    const numbers = ['いち', 'にー', 'さん'];

    for (let i = 0; i < numbers.length; i++) {
      btn.textContent = (i + 1) + '/3 再生中...';

      const audio = await Voice.fetchAndLoadAudio(numbers[i], preset.speakerId);
      if (audio) {
        await new Promise(resolve => {
          audio.onended = resolve;
          audio.onerror = resolve;
          setTimeout(resolve, 3000);
          audio.play().catch(resolve);
        });
        // 次の音声まで少し間を空ける
        await new Promise(r => setTimeout(r, 500));
      }
    }

    btn.textContent = '音声テスト（1〜3をカウント）';
    btn.disabled = false;
  },

  // === 画面スリープ防止 ===
  async requestWakeLock() {
    if (!('wakeLock' in navigator)) return;
    try {
      this.wakeLock = await navigator.wakeLock.request('screen');
    } catch (e) {}
  },

  releaseWakeLock() {
    if (this.wakeLock) {
      this.wakeLock.release();
      this.wakeLock = null;
    }
  }
};

document.addEventListener('DOMContentLoaded', () => app.init());
