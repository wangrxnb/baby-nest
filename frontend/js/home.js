// 首页：实时计时 + 即将到来的纪念日 + 最近故事

import { apiGet } from "./api.js";
import {
    $,
    applyCoupleNames,
    emptyState,
    escapeHtml,
    formatDateCN,
    truncate,
} from "./ui.js";
import { categoryMeta, state } from "./store.js";

let timerHandle = null;

export async function loadHome() {
    const summary = await apiGet("/api/summary");
    state.settings = { ...state.settings, ...summary.settings };

    applyCoupleNames(summary.settings);
    startTimer(summary.settings.together_since);
    renderStats(summary);

    const upcoming = [
        ...(summary.next_anniversaries || []),
        ...(summary.next_milestones || []),
    ]
        .sort((a, b) => (a.days_left ?? 0) - (b.days_left ?? 0))
        .slice(0, 4);
    renderUpcoming(upcoming);

    renderRecent(summary.recent_events || []);
}

function startTimer(since) {
    clearInterval(timerHandle);
    timerHandle = null;

    const els = {
        days: $("#timerDays"),
        hours: $("#timerHours"),
        minutes: $("#timerMinutes"),
        seconds: $("#timerSeconds"),
    };
    const hint = $("#timerHint");

    if (!since) {
        Object.values(els).forEach((el) => {
            if (el) el.textContent = "--";
        });
        hint.textContent = "还没有设置开始日期，点右上角 ⚙️ 设置一下吧";
        return;
    }

    const [year, month, day] = since.split("-").map(Number);
    const start = new Date(year, month - 1, day, 0, 0, 0);
    if (Number.isNaN(start.getTime())) {
        hint.textContent = "开始日期格式有点问题，去设置里检查一下吧";
        return;
    }

    hint.textContent = `从 ${formatDateCN(since)} 开始`;

    const tick = () => {
        const diff = Math.max(0, Date.now() - start.getTime());
        const totalSeconds = Math.floor(diff / 1000);
        const days = Math.floor(totalSeconds / 86400);
        const hours = Math.floor((totalSeconds % 86400) / 3600);
        const minutes = Math.floor((totalSeconds % 3600) / 60);
        const seconds = totalSeconds % 60;

        els.days.textContent = String(days);
        els.hours.textContent = String(hours).padStart(2, "0");
        els.minutes.textContent = String(minutes).padStart(2, "0");
        els.seconds.textContent = String(seconds).padStart(2, "0");
    };

    tick();
    timerHandle = setInterval(tick, 1000);
}

function renderStats(summary) {
    const stats = [
        `💝 ${summary.anniversary_count || 0} 个纪念日`,
        `📖 ${summary.event_count || 0} 个故事`,
        `🗺️ ${summary.province_count || 0} 个省份`,
        `📷 ${summary.photo_count || 0} 张照片`,
    ];
    const box = $("#heroStats");
    if (box) {
        box.innerHTML = stats
            .map((text) => `<span class="hero-stat">${text}</span>`)
            .join("");
    }
}

function renderUpcoming(items) {
    const box = $("#homeUpcoming");
    if (!box) return;

    if (!items.length) {
        box.innerHTML = emptyState(
            "💝",
            "还没有纪念日",
            "去「纪念日」页面添加，或在设置里填好「在一起的第一天」"
        );
        return;
    }

    box.innerHTML = items
        .map((item) => {
            const isMilestone = Boolean(item.milestone);
            const meta = isMilestone
                ? { emoji: item.emoji || "✨" }
                : categoryMeta(item.category);

            let countdown = "";
            if (item.days_left === 0) {
                countdown = `<div class="upcoming-days is-today"><strong>就是今天</strong></div>`;
            } else if (item.days_left !== null && item.days_left > 0) {
                countdown = `<div class="upcoming-days"><strong>${item.days_left}</strong><span>天后</span></div>`;
            }

            let dateLine;
            if (isMilestone) {
                dateLine = `${formatDateCN(item.date, { withWeekday: true })}${
                    item.note ? ` · ${item.note}` : ""
                }`;
            } else if (item.calendar_type === "lunar") {
                dateLine = `${item.lunar_label} · ${formatDateCN(item.next_date)}`;
            } else {
                dateLine = formatDateCN(item.next_date, { withWeekday: true });
            }

            return `<a class="upcoming-item" href="#anniversaries">
                <span class="upcoming-emoji">${meta.emoji}</span>
                <div class="upcoming-info">
                    <h3>${escapeHtml(item.title)}${isMilestone ? '<span class="auto-badge">自动</span>' : ""}</h3>
                    <p>${escapeHtml(dateLine)}</p>
                </div>
                ${countdown}
            </a>`;
        })
        .join("");
}

function renderRecent(items) {
    const box = $("#homeRecent");
    if (!box) return;

    if (!items.length) {
        box.innerHTML = emptyState("📖", "还没有故事", "去「时光轴」记录一个瞬间吧");
        return;
    }

    box.innerHTML = items
        .map((item) => {
            const cover = item.photos && item.photos[0];
            const thumb = cover
                ? `<img class="recent-thumb" src="${cover.thumb_url || cover.url}" alt="" loading="lazy" decoding="async">`
                : `<span class="recent-emoji">📖</span>`;
            const preview = truncate(item.content || "记录了这段时光", 30);

            return `<a class="recent-item" href="#timeline">
                ${thumb}
                <div class="recent-body">
                    <h3>${escapeHtml(item.title)}</h3>
                    <p>${escapeHtml(preview)}</p>
                    <span class="recent-date">${escapeHtml(formatDateCN(item.event_date))}</span>
                </div>
            </a>`;
        })
        .join("");
}
