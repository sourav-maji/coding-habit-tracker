import * as vscode from "vscode";

interface DayStats {
  timeMs: number;
  filesEdited: number;
}

type StatsStore = {
  [date: string]: DayStats;
};

const IDLE_LIMIT_MS = 30_000; // 30 seconds idle
let lastTypingTime = Date.now();
let stats: StatsStore = {};
let statusBarItem: vscode.StatusBarItem;

export function activate(context: vscode.ExtensionContext) {
  // Load stats from previous sessions
  stats = context.globalState.get<StatsStore>("stats", {});

  // Create status bar item
  statusBarItem = vscode.window.createStatusBarItem(
    vscode.StatusBarAlignment.Right,
    100
  );
  statusBarItem.command = "coding-habit-tracker.showTodayStats";
  statusBarItem.show();

  // Initial status bar update
  updateStatusBar();

  // Auto-refresh every second
  const interval = setInterval(() => updateStatusBar(), 1000);
  context.subscriptions.push({ dispose: () => clearInterval(interval) });

  // Track typing
  context.subscriptions.push(
    vscode.workspace.onDidChangeTextDocument(() => {
      const now = Date.now();
      const diff = now - lastTypingTime;

      const today = getTodayKey();
      if (!stats[today]) {
        stats[today] = { timeMs: 0, filesEdited: 0 };
      }

      // Only add time if user is not idle
      if (diff < IDLE_LIMIT_MS) {
        stats[today].timeMs += diff;
        stats[today].filesEdited += 1;
      }

      lastTypingTime = now;
      saveStats(context);
      updateStatusBar();
    })
  );

  // Pause timer when window loses focus
  context.subscriptions.push(
    vscode.window.onDidChangeWindowState((state) => {
      if (!state.focused) {
        lastTypingTime = Date.now();
      }
    })
  );

  // Register commands
  context.subscriptions.push(
    vscode.commands.registerCommand("coding-habit-tracker.showTodayStats", () =>
      showTodayStats()
    ),
    vscode.commands.registerCommand(
      "coding-habit-tracker.showWeeklyStats",
      () => showWeeklyStats()
    ),
    vscode.commands.registerCommand(
      "coding-habit-tracker.resetStats",
      async () => resetStats(context)
    )
  );
}

// ---------------- HELPERS ----------------

function getTodayKey(): string {
  return new Date().toISOString().split("T")[0];
}

function saveStats(context: vscode.ExtensionContext) {
  context.globalState.update("stats", stats);
}

function formatTime(ms: number): string {
  const minutes = Math.floor(ms / 60000);
  const hours = Math.floor(minutes / 60);
  const m = minutes % 60;
  return hours > 0 ? `${hours}h ${m}m` : `${m}m`;
}

function updateStatusBar() {
  const today = getTodayKey();
  const todayStats = stats[today] ?? { timeMs: 0, filesEdited: 0 };
  statusBarItem.text = `🧠 ${formatTime(todayStats.timeMs)}`;
  statusBarItem.tooltip = `Coding time today | Files edited: ${todayStats.filesEdited}`;
}

function showTodayStats() {
  const today = getTodayKey();
  const s = stats[today] ?? { timeMs: 0, filesEdited: 0 };
  vscode.window.showInformationMessage(
    `📅 Today: ${formatTime(s.timeMs)} | Files Edited: ${s.filesEdited}`
  );
}

function showWeeklyStats() {
  let totalMs = 0;
  let totalFiles = 0;
  const today = new Date();

  for (let i = 0; i < 7; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const key = d.toISOString().split("T")[0];

    if (stats[key]) {
      totalMs += stats[key].timeMs;
      totalFiles += stats[key].filesEdited;
    }
  }

  vscode.window.showInformationMessage(
    `📊 Weekly: ${formatTime(totalMs)} | Files Edited: ${totalFiles}`
  );
}

async function resetStats(context: vscode.ExtensionContext) {
  const confirm = await vscode.window.showWarningMessage(
    "Reset all coding stats?",
    "Yes",
    "No"
  );

  if (confirm === "Yes") {
    stats = {};
    saveStats(context);
    updateStatusBar();
  }
}

export function deactivate() {}
