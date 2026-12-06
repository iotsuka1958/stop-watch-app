(() => {
  "use strict";

  // =========================================================================
  // Shared Elements & Mode Switching
  // =========================================================================
  const tabTimerBtn = document.getElementById("tab-timer");
  const tabStopwatchBtn = document.getElementById("tab-stopwatch");
  const panelTimer = document.getElementById("panel-timer");
  const panelStopwatch = document.getElementById("panel-stopwatch");
  const appTitleEl = document.getElementById("app-title");
  const statusIndicatorEl = document.getElementById("status-indicator");
  const statusTextEl = document.getElementById("status-text");

  /** @type {"timer" | "stopwatch"} */
  let activeMode = "timer";

  // =========================================================================
  // Time Formatting Helpers
  // =========================================================================
  function formatMs(totalMs) {
    const safeMs = Math.max(0, Math.floor(totalMs));
    const minutes = Math.floor(safeMs / 60000);
    const seconds = Math.floor((safeMs % 60000) / 1000);
    const milliseconds = safeMs % 1000;

    const minStr = String(minutes).padStart(2, "0");
    const secStr = String(seconds).padStart(2, "0");
    const msStr = String(milliseconds).padStart(3, "0");

    return {
      main: `${minStr}:${secStr}`,
      ms: msStr,
      full: `${minStr}:${secStr}.${msStr}`,
    };
  }

  function formatSec(totalSeconds) {
    const safeSec = Math.max(0, Math.floor(totalSeconds));
    const minutes = Math.floor(safeSec / 60);
    const seconds = safeSec % 60;
    return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }

  // =========================================================================
  // Web Audio Alarm Engine
  // =========================================================================
  const alarmEnabledInput = document.getElementById("alarm-enabled");
  const alarmSoundSelect = document.getElementById("alarm-sound-select");
  const alarmTestBtn = document.getElementById("alarm-test-btn");

  let audioCtx = null;
  let alarmRepeatTimer = null;

  function ensureAudioContext() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) {
        audioCtx = new Ctx();
      }
    }
    if (audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playTone(ctx, freq, startOffset, duration, type = "sine", gainPeak = 0.25) {
    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function playAlarmOnce(soundType) {
    const ctx = ensureAudioContext();
    if (!ctx) return;

    if (soundType === "chime") {
      playTone(ctx, 523.25, 0, 0.28, "triangle", 0.25); // C5
      playTone(ctx, 659.25, 0.16, 0.3, "triangle", 0.25); // E5
      playTone(ctx, 783.99, 0.32, 0.45, "triangle", 0.28); // G5
    } else if (soundType === "bell") {
      playTone(ctx, 880, 0, 0.65, "sine", 0.3);
      playTone(ctx, 1760, 0, 0.45, "sine", 0.12);
      playTone(ctx, 880, 0.45, 0.7, "sine", 0.28);
    } else {
      // beep
      playTone(ctx, 880, 0, 0.12, "square", 0.14);
      playTone(ctx, 880, 0.18, 0.12, "square", 0.14);
      playTone(ctx, 880, 0.36, 0.18, "square", 0.14);
    }
  }

  function startAlarmLoop() {
    stopAlarmLoop();
    if (!alarmEnabledInput.checked) return;
    playAlarmOnce(alarmSoundSelect.value);
    let repeats = 0;
    alarmRepeatTimer = setInterval(() => {
      repeats += 1;
      if (repeats >= 18 || !alarmEnabledInput.checked) {
        stopAlarmLoop();
        return;
      }
      playAlarmOnce(alarmSoundSelect.value);
    }, 1600);
  }

  function stopAlarmLoop() {
    if (alarmRepeatTimer !== null) {
      clearInterval(alarmRepeatTimer);
      alarmRepeatTimer = null;
    }
  }

  alarmTestBtn.addEventListener("click", () => {
    playAlarmOnce(alarmSoundSelect.value);
  });

  // =========================================================================
  // Countdown Timer Mode
  // =========================================================================
  const cdProgressCircle = document.getElementById("cd-progress-circle");
  const cdDisplayEl = document.getElementById("cd-display");
  const cdMainEl = document.getElementById("cd-main");
  const cdTotalTextEl = document.getElementById("cd-total-text");
  const cdInputRow = document.getElementById("cd-input-row");
  const cdMinInput = document.getElementById("cd-min-input");
  const cdSecInput = document.getElementById("cd-sec-input");
  const presetBtns = Array.from(document.querySelectorAll(".preset-btn"));
  const cdAlarmBanner = document.getElementById("cd-alarm-banner");
  const cdStopAlarmBtn = document.getElementById("cd-stop-alarm-btn");
  const cdStartBtn = document.getElementById("cd-start-btn");
  const cdStartLabel = document.getElementById("cd-start-label");
  const cdPauseBtn = document.getElementById("cd-pause-btn");
  const cdResetBtn = document.getElementById("cd-reset-btn");

  const RING_RADIUS = 98;
  const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;
  cdProgressCircle.style.strokeDasharray = `${RING_CIRCUMFERENCE}`;
  cdProgressCircle.style.strokeDashoffset = "0";

  let cdTotalMs = 5 * 60 * 1000;
  let cdRemainingMs = cdTotalMs;
  let cdIsRunning = false;
  let cdIsFinished = false;
  let cdEndTime = 0;
  let cdRafId = null;

  function renderCountdown(remainingMs) {
    const displaySec = remainingMs <= 0 ? 0 : Math.ceil(remainingMs / 1000);
    const formatted = formatSec(displaySec);
    cdMainEl.textContent = formatted;
    cdTotalTextEl.textContent = formatSec(Math.round(cdTotalMs / 1000));
    cdDisplayEl.setAttribute("aria-label", formatted);

    const ratio = cdTotalMs > 0 ? Math.max(0, Math.min(1, remainingMs / cdTotalMs)) : 0;
    const offset = RING_CIRCUMFERENCE * (1 - ratio);
    cdProgressCircle.style.strokeDashoffset = `${offset}`;

    cdProgressCircle.classList.toggle("is-paused", !cdIsRunning && !cdIsFinished && remainingMs < cdTotalMs);
    cdProgressCircle.classList.toggle("is-warning", cdIsFinished || (cdIsRunning && remainingMs <= 10000));

    if (activeMode === "timer") {
      document.title = cdIsRunning ? `${formatted} - タイマー` : "タイマー & ストップウォッチ";
    }
  }

  function syncPresetHighlight() {
    const totalSec = Math.round(cdTotalMs / 1000);
    for (const btn of presetBtns) {
      btn.classList.toggle("is-selected", Number(btn.dataset.seconds) === totalSec);
    }
  }

  function syncInputsFromTotal() {
    const totalSec = Math.round(cdTotalMs / 1000);
    cdMinInput.value = String(Math.floor(totalSec / 60));
    cdSecInput.value = String(totalSec % 60);
  }

  function updateCountdownUI() {
    const hasPartialProgress = !cdIsRunning && cdRemainingMs > 0 && cdRemainingMs < cdTotalMs;

    cdStartBtn.disabled = cdIsRunning || cdTotalMs <= 0 || cdIsFinished;
    cdStartLabel.textContent = hasPartialProgress ? "再開" : "スタート";
    cdPauseBtn.disabled = !cdIsRunning;
    cdResetBtn.disabled = cdIsRunning || (!hasPartialProgress && !cdIsFinished);

    cdInputRow.classList.toggle("is-disabled", cdIsRunning || hasPartialProgress);
    cdMinInput.disabled = cdIsRunning || hasPartialProgress;
    cdSecInput.disabled = cdIsRunning || hasPartialProgress;
    for (const btn of presetBtns) {
      btn.disabled = cdIsRunning;
    }

    cdAlarmBanner.hidden = !cdIsFinished;

    if (activeMode === "timer") {
      updateHeaderStatus();
    }
  }

  function setCountdownDurationSeconds(seconds) {
    if (cdIsRunning) return;
    stopAlarmLoop();
    cdIsFinished = false;
    cdTotalMs = Math.max(0, seconds) * 1000;
    cdRemainingMs = cdTotalMs;
    syncInputsFromTotal();
    syncPresetHighlight();
    renderCountdown(cdRemainingMs);
    updateCountdownUI();
  }

  function handleInputDurationChange() {
    if (cdIsRunning) return;
    let mins = parseInt(cdMinInput.value, 10);
    let secs = parseInt(cdSecInput.value, 10);
    if (Number.isNaN(mins) || mins < 0) mins = 0;
    if (mins > 99) mins = 99;
    if (Number.isNaN(secs) || secs < 0) secs = 0;
    if (secs > 59) secs = 59;
    cdMinInput.value = String(mins);
    cdSecInput.value = String(secs);

    stopAlarmLoop();
    cdIsFinished = false;
    cdTotalMs = (mins * 60 + secs) * 1000;
    cdRemainingMs = cdTotalMs;
    syncPresetHighlight();
    renderCountdown(cdRemainingMs);
    updateCountdownUI();
  }

  function finishCountdown() {
    cdIsRunning = false;
    cdIsFinished = true;
    cdRemainingMs = 0;
    if (cdRafId !== null) {
      cancelAnimationFrame(cdRafId);
      cdRafId = null;
    }
    renderCountdown(0);
    updateCountdownUI();
    startAlarmLoop();
  }

  function cdTick() {
    if (!cdIsRunning) return;
    const remaining = cdEndTime - performance.now();
    if (remaining <= 0) {
      finishCountdown();
      return;
    }
    cdRemainingMs = remaining;
    renderCountdown(cdRemainingMs);
    cdRafId = requestAnimationFrame(cdTick);
  }

  function handleCdStart() {
    if (cdIsRunning || cdTotalMs <= 0 || cdIsFinished) return;
    ensureAudioContext();
    cdIsRunning = true;
    cdEndTime = performance.now() + cdRemainingMs;
    updateCountdownUI();
    cdRafId = requestAnimationFrame(cdTick);
  }

  function handleCdPause() {
    if (!cdIsRunning) return;
    cdRemainingMs = Math.max(0, cdEndTime - performance.now());
    cdIsRunning = false;
    if (cdRafId !== null) {
      cancelAnimationFrame(cdRafId);
      cdRafId = null;
    }
    renderCountdown(cdRemainingMs);
    updateCountdownUI();
  }

  function handleCdReset() {
    if (cdIsRunning) return;
    stopAlarmLoop();
    cdIsFinished = false;
    cdRemainingMs = cdTotalMs;
    renderCountdown(cdRemainingMs);
    updateCountdownUI();
  }

  cdStartBtn.addEventListener("click", handleCdStart);
  cdPauseBtn.addEventListener("click", handleCdPause);
  cdResetBtn.addEventListener("click", handleCdReset);
  cdStopAlarmBtn.addEventListener("click", () => {
    stopAlarmLoop();
    handleCdReset();
  });

  cdMinInput.addEventListener("change", handleInputDurationChange);
  cdSecInput.addEventListener("change", handleInputDurationChange);

  for (const btn of presetBtns) {
    btn.addEventListener("click", () => {
      setCountdownDurationSeconds(Number(btn.dataset.seconds));
    });
  }

  // =========================================================================
  // Stopwatch Mode
  // =========================================================================
  const timerDisplayEl = document.getElementById("timer-display");
  const timerMainEl = document.getElementById("timer-main");
  const timerMsEl = document.getElementById("timer-ms");
  const currentLapTimeEl = document.getElementById("current-lap-time");

  const startBtn = document.getElementById("start-btn");
  const swStartLabel = document.getElementById("sw-start-label");
  const stopBtn = document.getElementById("stop-btn");
  const lapBtn = document.getElementById("lap-btn");
  const resetBtn = document.getElementById("reset-btn");

  const lapsCountEl = document.getElementById("laps-count");
  const lapsEmptyEl = document.getElementById("laps-empty");
  const lapListEl = document.getElementById("lap-list");

  let swIsRunning = false;
  let swStartTime = 0;
  let swElapsedBeforePause = 0;
  let swLastLapTotalTime = 0;
  let swRafId = null;

  /** @type {{ number: number, diffMs: number, totalMs: number }[]} */
  let laps = [];

  function getSwCurrentElapsed() {
    if (!swIsRunning) {
      return swElapsedBeforePause;
    }
    return swElapsedBeforePause + (performance.now() - swStartTime);
  }

  function renderSwTime(elapsedMs) {
    const formatted = formatMs(elapsedMs);
    timerMainEl.textContent = formatted.main;
    timerMsEl.textContent = `.${formatted.ms}`;

    const currentLapMs = Math.max(0, elapsedMs - swLastLapTotalTime);
    currentLapTimeEl.textContent = formatMs(currentLapMs).full;

    if (activeMode === "stopwatch") {
      document.title = swIsRunning ? `${formatted.main} - ストップウォッチ` : "タイマー & ストップウォッチ";
    }
  }

  function updateSwUI() {
    startBtn.disabled = swIsRunning;
    swStartLabel.textContent = !swIsRunning && swElapsedBeforePause > 0 ? "再開" : "スタート";
    stopBtn.disabled = !swIsRunning;
    lapBtn.disabled = !swIsRunning;
    resetBtn.disabled = swIsRunning || (swElapsedBeforePause === 0 && laps.length === 0);

    if (activeMode === "stopwatch") {
      updateHeaderStatus();
    }
  }

  function swTick() {
    if (!swIsRunning) return;
    renderSwTime(getSwCurrentElapsed());
    swRafId = requestAnimationFrame(swTick);
  }

  function handleSwStart() {
    if (swIsRunning) return;
    swIsRunning = true;
    swStartTime = performance.now();
    updateSwUI();
    swRafId = requestAnimationFrame(swTick);
  }

  function handleSwStop() {
    if (!swIsRunning) return;
    swElapsedBeforePause = getSwCurrentElapsed();
    swIsRunning = false;
    if (swRafId !== null) {
      cancelAnimationFrame(swRafId);
      swRafId = null;
    }
    renderSwTime(swElapsedBeforePause);
    timerDisplayEl.setAttribute("aria-label", formatMs(swElapsedBeforePause).full);
    updateSwUI();
  }

  function handleSwReset() {
    if (swIsRunning) return;
    swElapsedBeforePause = 0;
    swLastLapTotalTime = 0;
    laps = [];
    renderSwTime(0);
    timerDisplayEl.setAttribute("aria-label", "00:00.000");
    renderLaps();
    updateSwUI();
  }

  function handleSwLap() {
    if (!swIsRunning) return;
    const totalMs = getSwCurrentElapsed();
    const diffMs = totalMs - swLastLapTotalTime;
    swLastLapTotalTime = totalMs;

    const newLap = {
      number: laps.length + 1,
      diffMs,
      totalMs,
    };

    // 新しいラップが先頭に来るように追加
    laps.unshift(newLap);
    renderLaps();
    renderSwTime(totalMs);
  }

  function renderLaps() {
    lapsCountEl.textContent = `${laps.length}件`;
    lapsEmptyEl.hidden = laps.length > 0;
    lapListEl.innerHTML = "";

    if (laps.length === 0) return;

    let fastestDiff = Infinity;
    let slowestDiff = -Infinity;

    if (laps.length >= 2) {
      for (const lap of laps) {
        if (lap.diffMs < fastestDiff) fastestDiff = lap.diffMs;
        if (lap.diffMs > slowestDiff) slowestDiff = lap.diffMs;
      }
    }

    const fragment = document.createDocumentFragment();

    for (const lap of laps) {
      const li = document.createElement("li");
      li.className = "lap-item";

      let badgeHtml = "";
      if (laps.length >= 2 && fastestDiff !== slowestDiff) {
        if (lap.diffMs === fastestDiff) {
          li.classList.add("is-fastest");
          badgeHtml = '<span class="lap-badge">最速</span>';
        } else if (lap.diffMs === slowestDiff) {
          li.classList.add("is-slowest");
          badgeHtml = '<span class="lap-badge">最遅</span>';
        }
      }

      const numSpan = document.createElement("span");
      numSpan.className = "lap-number";
      numSpan.innerHTML = `#${String(lap.number).padStart(2, "0")}${badgeHtml}`;

      const diffSpan = document.createElement("span");
      diffSpan.className = "lap-diff";
      diffSpan.textContent = `+${formatMs(lap.diffMs).full}`;

      const totalSpan = document.createElement("span");
      totalSpan.className = "lap-total";
      totalSpan.textContent = formatMs(lap.totalMs).full;

      li.append(numSpan, diffSpan, totalSpan);
      fragment.appendChild(li);
    }

    lapListEl.appendChild(fragment);
  }

  startBtn.addEventListener("click", handleSwStart);
  stopBtn.addEventListener("click", handleSwStop);
  lapBtn.addEventListener("click", handleSwLap);
  resetBtn.addEventListener("click", handleSwReset);

  // =========================================================================
  // Header Status & Tab Switching
  // =========================================================================
  function updateHeaderStatus() {
    if (activeMode === "timer") {
      appTitleEl.textContent = "カウントダウンタイマー";
      if (cdIsFinished) {
        statusIndicatorEl.dataset.state = "finished";
        statusTextEl.textContent = "終了";
      } else if (cdIsRunning) {
        statusIndicatorEl.dataset.state = "running";
        statusTextEl.textContent = "計測中";
      } else if (cdRemainingMs > 0 && cdRemainingMs < cdTotalMs) {
        statusIndicatorEl.dataset.state = "paused";
        statusTextEl.textContent = "一時停止";
      } else {
        statusIndicatorEl.dataset.state = "idle";
        statusTextEl.textContent = "待機中";
      }
    } else {
      appTitleEl.textContent = "ストップウォッチ";
      if (swIsRunning) {
        statusIndicatorEl.dataset.state = "running";
        statusTextEl.textContent = "計測中";
      } else if (swElapsedBeforePause > 0) {
        statusIndicatorEl.dataset.state = "paused";
        statusTextEl.textContent = "一時停止";
      } else {
        statusIndicatorEl.dataset.state = "idle";
        statusTextEl.textContent = "待機中";
      }
    }
  }

  /**
   * @param {"timer" | "stopwatch"} mode
   */
  function switchMode(mode) {
    if (activeMode === mode) return;
    activeMode = mode;

    const isTimer = mode === "timer";
    tabTimerBtn.classList.toggle("is-active", isTimer);
    tabTimerBtn.setAttribute("aria-selected", String(isTimer));
    tabStopwatchBtn.classList.toggle("is-active", !isTimer);
    tabStopwatchBtn.setAttribute("aria-selected", String(!isTimer));

    panelTimer.hidden = !isTimer;
    panelTimer.classList.toggle("is-active", isTimer);
    panelStopwatch.hidden = isTimer;
    panelStopwatch.classList.toggle("is-active", !isTimer);

    if (isTimer) {
      renderCountdown(cdIsRunning ? Math.max(0, cdEndTime - performance.now()) : cdRemainingMs);
      updateCountdownUI();
    } else {
      renderSwTime(getSwCurrentElapsed());
      updateSwUI();
    }
    updateHeaderStatus();
  }

  tabTimerBtn.addEventListener("click", () => switchMode("timer"));
  tabStopwatchBtn.addEventListener("click", () => switchMode("stopwatch"));

  // =========================================================================
  // Keyboard Shortcuts
  // =========================================================================
  document.addEventListener("keydown", (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (
      event.target instanceof HTMLInputElement ||
      event.target instanceof HTMLTextAreaElement ||
      event.target instanceof HTMLSelectElement
    ) {
      return;
    }

    if (event.key === "1") {
      switchMode("timer");
      return;
    }
    if (event.key === "2") {
      switchMode("stopwatch");
      return;
    }

    if (event.code === "Space") {
      if (event.target instanceof HTMLButtonElement) return;
      event.preventDefault();
      if (activeMode === "timer") {
        if (cdIsRunning) {
          handleCdPause();
        } else if (!cdIsFinished && cdTotalMs > 0) {
          handleCdStart();
        }
      } else {
        if (swIsRunning) {
          handleSwStop();
        } else {
          handleSwStart();
        }
      }
    } else if (event.key === "l" || event.key === "L") {
      if (activeMode === "stopwatch" && swIsRunning) {
        handleSwLap();
      }
    } else if (event.key === "r" || event.key === "R") {
      if (activeMode === "timer") {
        if (!cdIsRunning && (cdRemainingMs < cdTotalMs || cdIsFinished)) {
          handleCdReset();
        }
      } else {
        if (!swIsRunning && (swElapsedBeforePause > 0 || laps.length > 0)) {
          handleSwReset();
        }
      }
    }
  });

  // =========================================================================
  // Initialize
  // =========================================================================
  syncInputsFromTotal();
  syncPresetHighlight();
  renderCountdown(cdRemainingMs);
  updateCountdownUI();
  renderSwTime(0);
  updateSwUI();
  updateHeaderStatus();
})();
