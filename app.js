(() => {
  const STORAGE_KEY = "engStudyPlanner.v1";

  const DAY_NAMES = ["월", "화", "수", "목", "금", "토", "일"];

  const AREA_META = {
    vocab: { label: "단어", emoji: "📖", task: "새 단어 암기 + 어제 배운 단어 복습" },
    grammar: { label: "문법", emoji: "📝", task: "문법 포인트 1개 학습 + 예문 3개 만들기" },
    listening: { label: "리스닝", emoji: "🎧", task: "영어 뉴스/팟캐스트 듣고 핵심 내용 정리" },
    speaking: { label: "스피킹", emoji: "🗣️", task: "쉐도잉 또는 소리 내어 말하기 연습" },
    reading: { label: "리딩", emoji: "📰", task: "짧은 영어 기사/글 읽고 한 줄 요약" },
    writing: { label: "라이팅", emoji: "✍️", task: "영어 일기 또는 짧은 에세이 쓰기" },
  };

  const GOAL_RECOMMENDATIONS = {
    toeic: ["vocab", "grammar", "listening", "reading"],
    toefl: ["vocab", "listening", "reading", "writing"],
    ielts: ["vocab", "listening", "reading", "writing", "speaking"],
    conversation: ["vocab", "speaking", "listening"],
    exam: ["vocab", "grammar", "reading"],
    general: ["vocab", "grammar", "listening", "reading", "speaking", "writing"],
  };

  const $ = (sel) => document.querySelector(sel);

  const goalSelect = $("#goal");
  const dayToggles = document.querySelectorAll(".day-toggle");
  const minutesInput = $("#minutes");
  const minutesValue = $("#minutes-value");
  const areaChecks = document.querySelectorAll("#area-grid input[type=checkbox]");
  const generateBtn = $("#generate-btn");
  const regenerateBtn = $("#regenerate-btn");
  const resetBtn = $("#reset-btn");
  const schedulePanel = $("#schedule-panel");
  const scheduleGrid = $("#schedule-grid");
  const progressFill = $("#progress-fill");
  const progressText = $("#progress-text");

  let state = loadState();

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) {
      console.warn("failed to load saved state", e);
    }
    return { settings: null, schedule: null };
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      console.warn("failed to save state", e);
    }
  }

  function getSelectedDays() {
    return Array.from(dayToggles)
      .filter((btn) => btn.classList.contains("active"))
      .map((btn) => Number(btn.dataset.day));
  }

  function getSelectedAreas() {
    return Array.from(areaChecks)
      .filter((c) => c.checked)
      .map((c) => c.value);
  }

  function applyRecommendation(goal) {
    const rec = GOAL_RECOMMENDATIONS[goal] || [];
    areaChecks.forEach((c) => {
      c.checked = rec.includes(c.value);
    });
  }

  function buildSchedule(settings) {
    const { days, minutes, areas } = settings;
    const schedule = {};
    if (!areas.length || !days.length) return schedule;

    const n = areas.length;
    const rotationOffset = Math.floor(Math.random() * n);

    days.forEach((dayIdx, i) => {
      const focusArea = areas[(i + rotationOffset) % n];
      const boost = n > 1 ? Math.min(15, Math.round(minutes * 0.2)) : 0;
      const remaining = Math.max(minutes - boost, 0);
      const base = Math.floor(remaining / n);
      let leftover = remaining - base * n;

      const focusIdx = areas.indexOf(focusArea);
      const tasks = areas.map((area) => ({ area, mins: base }));

      // distribute leftover minutes round-robin starting at focus area
      for (let r = 0; r < leftover; r++) {
        tasks[(focusIdx + r) % n].mins += 1;
      }
      // apply the focus boost
      tasks[focusIdx].mins += boost;

      schedule[dayIdx] = {
        focusArea,
        tasks: tasks
          .filter((t) => t.mins > 0)
          .map((t) => ({ area: t.area, mins: t.mins, done: false })),
      };
    });

    return schedule;
  }

  function renderDayToggles() {
    dayToggles.forEach((btn) => {
      const d = Number(btn.dataset.day);
      const isActive = state.settings ? state.settings.days.includes(d) : d < 5; // default weekdays
      btn.classList.toggle("active", isActive);
    });
  }

  function renderSettings() {
    if (state.settings) {
      goalSelect.value = state.settings.goal;
      minutesInput.value = state.settings.minutes;
      minutesValue.textContent = state.settings.minutes;
      areaChecks.forEach((c) => {
        c.checked = state.settings.areas.includes(c.value);
      });
    }
    renderDayToggles();
  }

  function renderSchedule() {
    if (!state.schedule || Object.keys(state.schedule).length === 0) {
      schedulePanel.hidden = true;
      return;
    }
    schedulePanel.hidden = false;
    scheduleGrid.innerHTML = "";

    const orderedDays = Object.keys(state.schedule)
      .map(Number)
      .sort((a, b) => a - b);

    orderedDays.forEach((dayIdx) => {
      const day = state.schedule[dayIdx];
      const card = document.createElement("div");
      card.className = "day-card";

      const total = day.tasks.reduce((sum, t) => sum + t.mins, 0);
      const focusMeta = AREA_META[day.focusArea];

      card.innerHTML = `
        <h3>${DAY_NAMES[dayIdx]}요일</h3>
        <div class="day-total">총 ${total}분</div>
      `;

      day.tasks.forEach((t, taskIdx) => {
        const meta = AREA_META[t.area];
        const taskEl = document.createElement("div");
        taskEl.className = "task" + (t.done ? " done" : "");
        const inputId = `task-${dayIdx}-${taskIdx}`;
        taskEl.innerHTML = `
          <input type="checkbox" id="${inputId}" ${t.done ? "checked" : ""}>
          <label for="${inputId}">
            ${meta.emoji} <strong>${meta.label}</strong> — ${meta.task}
            <span class="task-mins">(${t.mins}분)</span>
          </label>
        `;
        taskEl.querySelector("input").addEventListener("change", (e) => {
          t.done = e.target.checked;
          taskEl.classList.toggle("done", t.done);
          saveState();
          updateProgress();
        });
        card.appendChild(taskEl);
      });

      const focusTag = document.createElement("span");
      focusTag.className = "focus-tag";
      focusTag.textContent = `오늘의 집중: ${focusMeta.emoji} ${focusMeta.label}`;
      card.appendChild(focusTag);

      scheduleGrid.appendChild(card);
    });

    updateProgress();
  }

  function updateProgress() {
    if (!state.schedule) return;
    let totalMins = 0;
    let doneMins = 0;
    Object.values(state.schedule).forEach((day) => {
      day.tasks.forEach((t) => {
        totalMins += t.mins;
        if (t.done) doneMins += t.mins;
      });
    });
    const pct = totalMins ? Math.round((doneMins / totalMins) * 100) : 0;
    progressFill.style.width = pct + "%";
    progressText.textContent = `${pct}% 완료 (${doneMins}/${totalMins}분)`;
  }

  function currentSettings() {
    return {
      goal: goalSelect.value,
      days: getSelectedDays(),
      minutes: Number(minutesInput.value),
      areas: getSelectedAreas(),
    };
  }

  function generate() {
    const settings = currentSettings();
    if (settings.days.length === 0) {
      alert("학습 가능한 요일을 최소 1개 이상 선택해주세요.");
      return;
    }
    if (settings.areas.length === 0) {
      alert("학습 영역을 최소 1개 이상 선택해주세요.");
      return;
    }
    state.settings = settings;
    state.schedule = buildSchedule(settings);
    saveState();
    renderSchedule();
    schedulePanel.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  // events
  goalSelect.addEventListener("change", () => applyRecommendation(goalSelect.value));

  dayToggles.forEach((btn) => {
    btn.addEventListener("click", () => btn.classList.toggle("active"));
  });

  minutesInput.addEventListener("input", () => {
    minutesValue.textContent = minutesInput.value;
  });

  generateBtn.addEventListener("click", generate);
  regenerateBtn.addEventListener("click", generate);

  resetBtn.addEventListener("click", () => {
    if (!state.schedule) return;
    Object.values(state.schedule).forEach((day) => {
      day.tasks.forEach((t) => (t.done = false));
    });
    saveState();
    renderSchedule();
  });

  // init
  renderSettings();
  if (state.schedule) renderSchedule();
})();
