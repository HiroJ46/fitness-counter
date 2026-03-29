// counter.js -- カウントロジック（自動・タップ共通）

class Counter {
  constructor() {
    this.count = 0;
    this.targetCount = 10;
    this.isRunning = false;
    this.intervalId = null;
    this.onCount = null;      // カウント時のコールバック
    this.onGoalReached = null; // 目標達成時のコールバック
  }

  reset() {
    this.stop();
    this.count = 0;
  }

  // 自動カウント開始
  start(intervalSec) {
    if (this.isRunning) return;
    this.isRunning = true;

    // 開始直後に最初の1カウント
    this.increment();

    this.intervalId = setInterval(() => {
      this.increment();
    }, intervalSec * 1000);
  }

  // 自動カウント停止
  stop() {
    this.isRunning = false;
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  // 1カウント進める（タップモードからも呼ばれる）
  increment() {
    // 目標に達している場合はカウントしない
    if (this.targetCount > 0 && this.count >= this.targetCount) {
      this.stop();
      return;
    }

    this.count++;

    if (this.onCount) {
      this.onCount(this.count);
    }

    // 目標達成チェック
    if (this.targetCount > 0 && this.count >= this.targetCount) {
      this.stop();
      if (this.onGoalReached) {
        this.onGoalReached(this.count);
      }
    }
  }
}
