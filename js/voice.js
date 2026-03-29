// voice.js -- VOICEVOX Web API を使った音声合成

const Voice = {
  API_BASE: 'https://api.tts.quest/v3/voicevox/synthesis',

  // キャッシュ: presetId → { 'num_1': Audio, 'num_2': Audio, ... }
  audioCache: {},
  isLoading: false,
  onLoadProgress: null,

  // === 声パターン（VOICEVOX男性キャラ） ===
  presets: [
    {
      id: 'ryusei',
      name: '青山龍星（力強い）',
      desc: '低く太い声でズシッとカウント',
      icon: '&#128170;',
      speakerId: 13,
    },
    {
      id: 'takehiro',
      name: '玄野武宏（標準）',
      desc: '落ち着いた男性声でカウント',
      icon: '&#128104;',
      speakerId: 11,
    },
    {
      id: 'takehiro_tsun',
      name: '玄野武宏（ツンギレ）',
      desc: '鋭く強めの声で追い込む',
      icon: '&#128293;',
      speakerId: 40,
    },
    {
      id: 'kotaro',
      name: '白上虎太郎（元気）',
      desc: '明るく元気な声でカウント',
      icon: '&#9889;',
      speakerId: 12,
    },
    {
      id: 'kotaro_oko',
      name: '白上虎太郎（おこ）',
      desc: '怒り気味にビシビシカウント',
      icon: '&#128165;',
      speakerId: 34,
    },
    {
      id: 'kenzaki',
      name: '剣崎雌雄（渋い）',
      desc: '渋めの落ち着いた声でカウント',
      icon: '&#129504;',
      speakerId: 21,
    },
    {
      id: 'akashi',
      name: '雀松朱司',
      desc: '個性的な男性声でカウント',
      icon: '&#127908;',
      speakerId: 52,
    },
    {
      id: 'sourin',
      name: '麒ヶ島宗麟',
      desc: '重厚な声でカウント',
      icon: '&#128227;',
      speakerId: 53,
    }
  ],

  init() {},

  getPreset(presetId) {
    return this.presets.find(p => p.id === presetId) || this.presets[0];
  },

  // 日本語の数字→読み（ひらがな統一、ローマ字対応表付き）
  // 1:いち(ichi) 2:にい(nii) 3:さん(san) 4:よん(yon) 5:ごお(goo)
  // 6:ろく(roku) 7:なな(nana) 8:はち(hachi) 9:きゅう(kyuu) 10:じゅう(juu)
  japaneseNumbers: {
    1: 'いち', 2: 'にい', 3: 'さん', 4: 'よん', 5: 'ごお',
    6: 'ろく', 7: 'なな', 8: 'はち', 9: 'きゅう', 10: 'じゅう',
    11: 'じゅういち', 12: 'じゅうにい', 13: 'じゅうさん', 14: 'じゅうよん',
    15: 'じゅうごお', 16: 'じゅうろく', 17: 'じゅうなな', 18: 'じゅうはち',
    19: 'じゅうきゅう', 20: 'にじゅう'
  },

  toJapanese(num) {
    return this.japaneseNumbers[num] || String(num);
  },

  // === API呼び出し1回分（リトライなし） ===
  async fetchAudioOnce(text, speakerId) {
    const url = this.API_BASE + '?text=' + encodeURIComponent(text) + '&speaker=' + speakerId;

    const res = await fetch(url);
    if (!res.ok) {
      throw new Error('HTTP ' + res.status);
    }
    const data = await res.json();

    // レート制限
    if (!data.success && data.retryAfter) {
      throw { retryAfter: data.retryAfter };
    }
    if (!data.success) {
      throw new Error('API returned success=false');
    }

    const audioUrl = data.mp3DownloadUrl || data.mp3StreamingUrl;
    if (!audioUrl) {
      throw new Error('No audio URL in response');
    }

    // 音声生成完了を待つ
    if (data.audioStatusUrl) {
      await this.waitForAudioReady(data.audioStatusUrl);
    }

    // Audioオブジェクトを作成して読み込み完了を待つ
    const audio = new Audio();
    await new Promise((resolve, reject) => {
      audio.oncanplaythrough = resolve;
      audio.onerror = () => reject(new Error('audio load failed'));
      setTimeout(resolve, 8000); // 8秒タイムアウト
      audio.src = audioUrl;
      audio.load();
    });

    return audio;
  },

  // === リトライ付きAPI呼び出し（最大5回まで必ず成功させる） ===
  async fetchAndLoadAudio(text, speakerId) {
    for (let attempt = 1; attempt <= 5; attempt++) {
      try {
        const audio = await this.fetchAudioOnce(text, speakerId);
        console.log('OK: "' + text + '" (attempt ' + attempt + ')');
        return audio;
      } catch (e) {
        if (e.retryAfter) {
          // レート制限 → 指定秒数+1秒待ってリトライ
          console.log('Rate limited for "' + text + '", waiting ' + e.retryAfter + 's...');
          await this.sleep((e.retryAfter + 1) * 1000);
        } else {
          // その他のエラー → 2秒待ってリトライ
          console.warn('Error for "' + text + '" (attempt ' + attempt + '):', e.message || e);
          await this.sleep(2000);
        }
      }
    }
    console.error('FAILED after 5 attempts: "' + text + '"');
    return null;
  },

  // 音声生成ステータスをポーリング
  async waitForAudioReady(statusUrl) {
    for (let i = 0; i < 20; i++) { // 最大20秒
      try {
        const res = await fetch(statusUrl);
        const data = await res.json();
        if (data.isAudioReady) return;
      } catch (e) {
        // ignore
      }
      await this.sleep(1000);
    }
  },

  sleep(ms) {
    return new Promise(r => setTimeout(r, ms));
  },

  // === 音声プリロード（1〜20を全部揃えるまで完了しない） ===
  async preloadPreset(presetId, targetCount) {
    const preset = this.getPreset(presetId);

    if (this.audioCache[preset.id]) return;

    this.isLoading = true;
    const cache = {};
    const maxCount = Math.min(targetCount || 20, 20);

    // 1〜maxCount + 終了音声
    const items = [];
    for (let i = 1; i <= maxCount; i++) {
      items.push({ key: 'num_' + i, text: this.toJapanese(i) });
    }
    const total = items.length;

    // ===== 第1ラウンド：1つずつ順番にロード =====
    for (let i = 0; i < items.length; i++) {
      if (this.onLoadProgress) {
        this.onLoadProgress(i, total);
      }

      const audio = await this.fetchAndLoadAudio(items[i].text, preset.speakerId);
      if (audio) {
        cache[items[i].key] = audio;
      }

      // レート制限対策：次まで待つ
      if (i < items.length - 1) {
        await this.sleep(800);
      }
    }

    // ===== 第2ラウンド：失敗したものだけ再トライ =====
    const missing = items.filter(item => !cache[item.key]);
    if (missing.length > 0) {
      console.log('Retrying ' + missing.length + ' missing items...');
      if (this.onLoadProgress) {
        this.onLoadProgress(total - missing.length, total);
      }

      // 少し長めに待ってからリトライ
      await this.sleep(3000);

      for (let i = 0; i < missing.length; i++) {
        const audio = await this.fetchAndLoadAudio(missing[i].text, preset.speakerId);
        if (audio) {
          cache[missing[i].key] = audio;
        }
        if (i < missing.length - 1) {
          await this.sleep(1000);
        }
      }
    }

    if (this.onLoadProgress) {
      this.onLoadProgress(total, total);
    }

    this.audioCache[preset.id] = cache;
    this.isLoading = false;

    // 結果レポート
    const loadedCount = Object.keys(cache).length;
    const failedItems = items.filter(item => !cache[item.key]);
    console.log('Preload complete: ' + loadedCount + '/' + total);
    if (failedItems.length > 0) {
      console.error('MISSING:', failedItems.map(i => i.text).join(', '));
    }
  },

  // === 再生（シンプルに数字だけ） ===
  speak(number, settings) {
    const preset = this.getPreset(settings.presetId);
    const cache = this.audioCache[preset.id];
    if (!cache) return;

    const audio = cache['num_' + number];
    if (audio) {
      audio.currentTime = 0;
      audio.play().catch(e => console.warn('Play error:', e));
    }
  },

  clearCache() {
    this.audioCache = {};
  }
};
