// 小日子：姨妈记录、周期统计与日历预测

import { apiDelete, apiGet, apiSend } from "./api.js";
import {
    $,
    closeModal,
    confirmDialog,
    emptyState,
    escapeHtml,
    formatDateCN,
    openModal,
    todayISO,
    toast,
} from "./ui.js";

let data = { records: [], stats: {}, symptom_options: [] };
let intimacyData = { records: [], protection_options: [] };
let recordCache = new Map();
let calendarYear = new Date().getFullYear();
let calendarMonth = new Date().getMonth();
let initialized = false;

/* ---------- 数据加载 ---------- */

export async function loadPeriods() {
    const [periodData, intimacy] = await Promise.all([
        apiGet("/api/periods"),
        apiGet("/api/intimacy"),
    ]);
    data = periodData;
    intimacyData = intimacy;
    recordCache = new Map((data.records || []).map((record) => [record.id, record]));

    if (!initialized) {
        const now = new Date();
        calendarYear = now.getFullYear();
        calendarMonth = now.getMonth();
        initialized = true;
    }

    renderStats();
    renderCalendar();
    renderRecords();
    renderIntimacy();
}

/* ---------- 日期工具 ---------- */

function parseISO(value) {
    const [year, month, day] = value.split("-").map(Number);
    return new Date(year, month - 1, day);
}

function toISO(dateObj) {
    const month = String(dateObj.getMonth() + 1).padStart(2, "0");
    const day = String(dateObj.getDate()).padStart(2, "0");
    return `${dateObj.getFullYear()}-${month}-${day}`;
}

function addDays(dateObj, days) {
    const copy = new Date(dateObj);
    copy.setDate(copy.getDate() + days);
    return copy;
}

function monthDay(value) {
    const [, month, day] = value.split("-").map(Number);
    return `${month} 月 ${day} 日`;
}

function daysBetween(start, end) {
    return Math.round((end.getTime() - start.getTime()) / 86400000);
}

function currentTime() {
    const now = new Date();
    return `${String(now.getHours()).padStart(2, "0")}:${String(
        now.getMinutes()
    ).padStart(2, "0")}`;
}

/* ---------- 统计卡片 ---------- */

function renderStats() {
    const box = $("#periodStats");
    if (!box) return;

    const stats = data.stats || {};
    const records = data.records || [];

    let nextValue = "--";
    let nextSub = "记录一次后开始预测";
    if (stats.days_until !== null && stats.days_until !== undefined) {
        if (stats.days_until > 0) {
            nextValue = `${stats.days_until}<span>天</span>`;
            nextSub = `预计 ${formatDateCN(stats.next_start)}`;
        } else if (stats.days_until === 0) {
            nextValue = "就是今天";
            nextSub = "预计今天来，记得照顾好自己";
        } else {
            nextValue = `推迟 ${-stats.days_until}<span>天</span>`;
            nextSub = `原预计 ${formatDateCN(stats.next_start)}`;
        }
    }

    let lastValue = "--";
    let lastSub = "还没有记录";
    if (records.length && stats.last_start) {
        lastValue = monthDay(stats.last_start);
        lastSub = `${stats.last_start.slice(0, 4)} 年 · ${
            stats.ongoing ? "进行中 · " : ""
        }周期第 ${stats.cycle_day} 天`;
    }

    const card = (label, value, sub) => `<div class="period-stat glass-card">
        <span class="period-stat-label">${label}</span>
        <strong class="period-stat-value">${value}</strong>
        <span class="period-stat-sub">${escapeHtml(sub)}</span>
    </div>`;

    box.innerHTML = [
        card("距离下次", nextValue, nextSub),
        card("上次月经", lastValue, lastSub),
        card(
            "平均周期",
            `${stats.avg_cycle || 28}<span>天</span>`,
            stats.cycle_from_records
                ? `根据 ${stats.record_count} 次记录估算`
                : "默认 28 天，多记录会更准"
        ),
        card(
            "平均经期",
            `${stats.avg_period || 5}<span>天</span>`,
            stats.period_from_records
                ? "根据已结束的记录估算"
                : "默认 5 天"
        ),
    ].join("");
}

/* ---------- 日历 ---------- */

function actualDays() {
    const days = new Set();
    const today = parseISO(todayISO());

    (data.records || []).forEach((record) => {
        const start = parseISO(record.start_date);
        const end = record.end_date ? parseISO(record.end_date) : today;
        if (end < start) return;

        let cursor = start;
        for (let guard = 0; cursor <= end && guard < 60; guard += 1) {
            days.add(toISO(cursor));
            cursor = addDays(cursor, 1);
        }
    });
    return days;
}

function predictedDays() {
    const days = new Set();
    const stats = data.stats || {};
    const periodLength = stats.avg_period || 5;
    const today = parseISO(todayISO());

    (stats.predictions || []).forEach((startValue) => {
        let cursor = parseISO(startValue);
        for (let index = 0; index < periodLength; index += 1) {
            // 已经过去的预测日期不再显示，只保留今天及以后
            if (cursor >= today) days.add(toISO(cursor));
            cursor = addDays(cursor, 1);
        }
    });
    return days;
}

function fertilityPrediction() {
    const fertile = new Set();
    const ovulation = new Set();
    const today = parseISO(todayISO());

    // 排卵日约在下次经期前 14 天，易孕期为排卵日前 5 天到后 1 天
    (data.stats?.predictions || []).forEach((startValue) => {
        const periodStart = parseISO(startValue);
        const ovulationDay = addDays(periodStart, -14);

        if (ovulationDay >= today) ovulation.add(toISO(ovulationDay));
        for (let offset = -5; offset <= 1; offset += 1) {
            const day = addDays(ovulationDay, offset);
            if (day >= today) fertile.add(toISO(day));
        }
    });

    return { fertile, ovulation };
}

function safePrediction(fertile, predicted) {
    const safe = new Set();
    const predictions = (data.stats?.predictions || []).map(parseISO);
    if (!predictions.length) return safe;

    const today = parseISO(todayISO());
    const actual = actualDays();
    const lastStart = predictions[predictions.length - 1];
    const rangeEnd = addDays(
        lastStart,
        (data.stats.avg_period || 5) - 1
    );

    let cursor = today;
    for (let guard = 0; cursor <= rangeEnd && guard < 400; guard += 1) {
        const value = toISO(cursor);
        if (!actual.has(value) && !predicted.has(value) && !fertile.has(value)) {
            safe.add(value);
        }
        cursor = addDays(cursor, 1);
    }
    return safe;
}

function calendarPrediction() {
    const periods = actualDays();
    const predictedPeriod = predictedDays();
    const { fertile, ovulation } = fertilityPrediction();

    return {
        periods,
        predictedPeriod,
        fertile,
        ovulation,
        safe: safePrediction(fertile, predictedPeriod),
        intimacyDates: new Set(
            (intimacyData.records || []).map((record) => record.date)
        ),
    };
}

function dayStatus(value, prediction) {
    const classes = [];
    const statuses = [];
    let kind = "";

    if (value === todayISO()) {
        classes.push("is-today");
        statuses.push("今天");
    }

    if (prediction.periods.has(value)) {
        kind = "period";
        classes.push("is-period");
        statuses.push("经期");
    } else if (prediction.predictedPeriod.has(value)) {
        kind = "predicted";
        classes.push("is-predicted");
        statuses.push("预测经期");
    } else if (prediction.fertile.has(value)) {
        kind = "fertile";
        classes.push("is-fertile");
        statuses.push(prediction.ovulation.has(value) ? "预测排卵日" : "预测易孕期");
    } else if (prediction.safe.has(value)) {
        kind = "safe";
        classes.push("is-safe");
        statuses.push("预测安全期");
    }

    if (
        prediction.ovulation.has(value) &&
        !prediction.periods.has(value) &&
        !prediction.predictedPeriod.has(value)
    ) {
        classes.push("is-ovulation");
    }
    if (prediction.intimacyDates.has(value)) {
        classes.push("has-intimacy");
        statuses.push("爱爱记录");
    }

    return { kind, classes, statuses };
}

function findPeriodRecordForDate(value) {
    return (data.records || []).find((record) => {
        const end = record.end_date || todayISO();
        return value >= record.start_date && value <= end;
    });
}

function findIntimacyRecordForDate(value) {
    return (intimacyData.records || []).find((record) => record.date === value);
}

function openDayDetail(value) {
    const prediction = calendarPrediction();
    const status = dayStatus(value, prediction);
    const dateObj = parseISO(value);
    const diff = daysBetween(parseISO(todayISO()), dateObj);
    const relative = diff === 0 ? "今天" : diff > 0 ? `${diff} 天后` : `${-diff} 天前`;

    const statusClass = {
        今天: "today",
        经期: "period",
        预测经期: "predicted",
        预测排卵日: "fertile",
        预测易孕期: "fertile",
        预测安全期: "safe",
        爱爱记录: "intimacy",
    };
    const tagsHtml = status.statuses.length
        ? `<div class="cal-detail-tags">${status.statuses
              .map(
                  (text) =>
                      `<span class="cal-status ${statusClass[text] || ""}">${escapeHtml(text)}</span>`
              )
              .join("")}</div>`
        : `<div class="cal-detail-tags"><span class="cal-status muted">暂无预测</span></div>`;

    const periodRecord = findPeriodRecordForDate(value);
    let periodHtml;
    if (periodRecord) {
        const dayNumber =
            daysBetween(parseISO(periodRecord.start_date), dateObj) + 1;
        const rangeText = periodRecord.end_date
            ? `${monthDay(periodRecord.start_date)} – ${monthDay(periodRecord.end_date)}`
            : `${monthDay(periodRecord.start_date)} 开始 · 进行中`;
        const symptomLabels = (periodRecord.symptoms || [])
            .map((key) => {
                const option = (data.symptom_options || []).find(
                    (item) => item.key === key
                );
                return option ? option.label : key;
            })
            .join(" · ");

        periodHtml = `<div class="cal-detail-section">
            <h4>🌸 经期</h4>
            <p>经期第 ${dayNumber} 天 · ${escapeHtml(rangeText)}</p>
            ${symptomLabels ? `<p>身体感受：${escapeHtml(symptomLabels)}</p>` : ""}
            ${periodRecord.note ? `<p class="cal-detail-note">${escapeHtml(periodRecord.note)}</p>` : ""}
        </div>`;
    } else {
        const hints = {
            predicted: "这天是预测经期，按平均周期估算。",
            fertile: "这天在预测易孕期内，排卵日通常在下次经期前 14 天。",
            safe: "这天在预测安全期内，仅作参考，不能作为可靠避孕依据。",
        };
        periodHtml = `<div class="cal-detail-section">
            <h4>🌸 经期</h4>
            <p class="cal-detail-muted">${hints[status.kind] || "这天没有经期记录。"}</p>
        </div>`;
    }

    const intimacyRecord = findIntimacyRecordForDate(value);
    let intimacyHtml;
    if (intimacyRecord) {
        const events = intimacyRecord.events || [];
        const eventsHtml = events.length
            ? `<div class="intimacy-events">${events
                  .map(
                      (event) => `<span class="intimacy-event">
                          <span class="intimacy-event-time">${event.time}</span>
                          <span class="intimacy-event-protection">${escapeHtml(protectionLabel(event.protection))}</span>
                      </span>`
                  )
                  .join("")}</div>`
            : "";
        intimacyHtml = `<div class="cal-detail-section">
            <h4>💞 爱爱${events.length ? ` · ${events.length} 次` : ""}</h4>
            ${eventsHtml}
            ${intimacyRecord.note ? `<p class="cal-detail-note">${escapeHtml(intimacyRecord.note)}</p>` : ""}
        </div>`;
    } else {
        intimacyHtml = `<div class="cal-detail-section">
            <h4>💞 爱爱</h4>
            <p class="cal-detail-muted">这天没有爱爱记录。</p>
        </div>`;
    }

    openModal(
        formatDateCN(value, { withWeekday: true }),
        `<div class="cal-day-detail">
            <p class="cal-detail-sub">${escapeHtml(value)} · ${relative}</p>
            ${tagsHtml}
            ${periodHtml}
            ${intimacyHtml}
            <div class="modal-actions">
                <button type="button" class="btn btn-primary" data-close-detail>知道啦</button>
            </div>
        </div>`,
        {
            onMount(body) {
                body.querySelector("[data-close-detail]").addEventListener(
                    "click",
                    closeModal
                );
            },
        }
    );
}

function renderCalendar() {
    const title = $("#calTitle");
    const grid = $("#calendarGrid");
    if (!title || !grid) return;

    title.textContent = `${calendarYear} 年 ${calendarMonth + 1} 月`;

    const firstDay = new Date(calendarYear, calendarMonth, 1);
    const offset = (firstDay.getDay() + 6) % 7; // 周一作为一周的第一天
    const totalDays = new Date(calendarYear, calendarMonth + 1, 0).getDate();
    const prediction = calendarPrediction();

    const cells = [];
    for (let index = 0; index < offset; index += 1) {
        cells.push('<span class="cal-cell is-empty"></span>');
    }

    for (let day = 1; day <= totalDays; day += 1) {
        const dateObj = new Date(calendarYear, calendarMonth, day);
        const value = toISO(dateObj);
        const status = dayStatus(value, prediction);
        const classes = ["cal-cell", ...status.classes];

        const label = status.statuses.length
            ? `${value} ${status.statuses.join(" ")}`
            : value;
        cells.push(
            `<button type="button" class="${classes.join(" ")}" data-date="${value}" aria-label="${label}" title="${label}">${day}</button>`
        );
    }

    grid.innerHTML = cells.join("");

    const note = $("#periodPredictionNote");
    if (note) {
        note.textContent =
            data.records && data.records.length
                ? `按平均 ${data.stats.avg_cycle} 天周期估算，易孕期和安全期仅供参考，不能作为可靠避孕依据；身体有异常请咨询医生。`
                : "记录第一次姨妈后，这里会自动预测下一次、易孕期和安全期。";
    }

    syncPanelHeights();
}

function syncPanelHeights() {
    const calendar = document.querySelector(".period-calendar");
    const records = document.querySelector(".period-records");
    if (!calendar || !records) return;

    if (window.matchMedia("(max-width: 860px)").matches) {
        records.style.height = "";
        return;
    }
    if (!calendar.offsetHeight) return;
    records.style.height = `${calendar.offsetHeight}px`;
}

/* ---------- 记录列表 ---------- */

function renderRecords() {
    const box = $("#periodRecordList");
    if (!box) return;

    const records = data.records || [];
    if (!records.length) {
        box.innerHTML = emptyState("🌸", "还没有记录", "点「记录姨妈」开始记录吧");
        return;
    }

    const today = parseISO(todayISO());
    const symptomLabel = (key) => {
        const option = (data.symptom_options || []).find((item) => item.key === key);
        return option ? option.label : key;
    };

    box.innerHTML = records
        .slice(0, 10)
        .map((record) => {
            const start = parseISO(record.start_date);
            const end = record.end_date ? parseISO(record.end_date) : null;
            const ongoing = !end;
            const duration = (ongoing ? today : end) < start
                ? 1
                : daysBetween(start, ongoing ? today : end) + 1;

            const range = end
                ? `${monthDay(record.start_date)} – ${monthDay(record.end_date)}`
                : `${monthDay(record.start_date)} 开始`;
            const symptomText = record.symptoms
                .map(symptomLabel)
                .join(" · ");

            return `<article class="period-record">
                <div class="period-record-main">
                    <div class="period-record-title-row">
                        <h3>${escapeHtml(range)}</h3>
                        <span class="anniv-tag">${ongoing ? `已持续 ${duration} 天` : `${duration} 天`}</span>
                        ${ongoing ? '<span class="anniv-tag period-ongoing-tag">进行中</span>' : ""}
                    </div>
                    <p class="period-record-sub">${escapeHtml(record.start_date)}</p>
                    ${symptomText ? `<p class="period-record-symptoms">${escapeHtml(symptomText)}</p>` : ""}
                    ${record.note ? `<p class="period-record-note">${escapeHtml(record.note)}</p>` : ""}
                </div>
                <div class="period-record-actions">
                    ${
                        ongoing
                            ? `<button type="button" class="btn btn-ghost btn-small" data-end="${record.id}">今天结束</button>`
                            : ""
                    }
                    <button type="button" class="icon-btn" data-edit="${record.id}" title="编辑" aria-label="编辑">✏️</button>
                    <button type="button" class="icon-btn" data-del="${record.id}" title="删除" aria-label="删除">🗑️</button>
                </div>
            </article>`;
        })
        .join("");
}

/* ---------- 爱爱记录 ---------- */

function protectionLabel(key) {
    const option = (intimacyData.protection_options || []).find(
        (item) => item.key === key
    );
    return option ? option.label : "其他措施";
}

function renderIntimacy() {
    const list = $("#intimacyList");
    const summary = $("#intimacySummary");
    if (!list || !summary) return;

    const records = intimacyData.records || [];
    if (!records.length) {
        summary.textContent = "把你们的亲密时刻也收进小窝里吧";
        list.innerHTML = emptyState(
            "💞",
            "还没有爱爱记录",
            "点右上角「记录爱爱」添加第一条"
        );
        return;
    }

    const today = parseISO(todayISO());
    const monthPrefix = todayISO().slice(0, 7);
    const monthCount = records
        .filter((record) => record.date.startsWith(monthPrefix))
        .reduce((sum, record) => sum + (record.events || []).length, 0);

    const latestRecord = records[0];
    const latestEvents = latestRecord.events || [];
    const latestTime = latestEvents.length
        ? latestEvents[latestEvents.length - 1].time
        : "";
    const daysAgo = daysBetween(parseISO(latestRecord.date), today);
    const agoText =
        daysAgo === 0 ? "今天" : daysAgo === 1 ? "昨天" : `${daysAgo} 天前`;
    summary.textContent = `这个月 ${monthCount} 次 · 最近一次 ${agoText}${
        latestTime ? ` ${latestTime}` : ""
    }`;

    list.innerHTML = records
        .slice(0, 12)
        .map((record) => {
            const events = record.events || [];
            const agoDays = daysBetween(parseISO(record.date), today);
            const ago =
                agoDays === 0 ? "今天" : agoDays === 1 ? "昨天" : `${agoDays} 天前`;

            const eventsHtml = events.length
                ? `<div class="intimacy-events">${events
                      .map(
                          (event) => `<span class="intimacy-event">
                              <span class="intimacy-event-time">${event.time}</span>
                              <span class="intimacy-event-protection">${escapeHtml(
                                  protectionLabel(event.protection)
                              )}</span>
                          </span>`
                      )
                      .join("")}</div>`
                : `<p class="intimacy-events-empty">这一天没有记录具体时间</p>`;

            return `<article class="intimacy-card">
                <div class="intimacy-card-main">
                    <div class="intimacy-title-row">
                        <h3>${escapeHtml(formatDateCN(record.date, { withWeekday: true }))}</h3>
                        ${events.length ? `<span class="anniv-tag">${events.length} 次</span>` : ""}
                        <span class="intimacy-ago">${ago}</span>
                    </div>
                    ${eventsHtml}
                    ${record.note ? `<p class="intimacy-note">${escapeHtml(record.note)}</p>` : ""}
                </div>
                <div class="intimacy-actions">
                    <button type="button" class="icon-btn" data-intimacy-edit="${record.id}" title="编辑" aria-label="编辑">✏️</button>
                    <button type="button" class="icon-btn" data-intimacy-del="${record.id}" title="删除" aria-label="删除">🗑️</button>
                </div>
            </article>`;
        })
        .join("");
}

/* ---------- 交互 ---------- */

const addBtn = $("#addPeriodBtn");
if (addBtn) addBtn.addEventListener("click", () => openPeriodForm(null));

const addIntimacyBtn = $("#addIntimacyBtn");
if (addIntimacyBtn) {
    addIntimacyBtn.addEventListener("click", () => openIntimacyForm(null));
}

const intimacyList = $("#intimacyList");
if (intimacyList) {
    intimacyList.addEventListener("click", async (event) => {
        const editBtn = event.target.closest("[data-intimacy-edit]");
        const delBtn = event.target.closest("[data-intimacy-del]");
        const findRecord = (id) =>
            (intimacyData.records || []).find(
                (record) => record.id === Number(id)
            );

        if (editBtn) {
            const record = findRecord(editBtn.dataset.intimacyEdit);
            if (record) openIntimacyForm(record);
            return;
        }

        if (delBtn) {
            const record = findRecord(delBtn.dataset.intimacyDel);
            if (!record) return;
            const count = (record.events || []).length;
            const ok = await confirmDialog(
                `确定删除 ${formatDateCN(record.date)} 的${
                    count ? `${count} 次记录` : "记录"
                }吗？删除后就找不回来了。`
            );
            if (!ok) return;
            try {
                await apiDelete(`/api/intimacy/${record.id}`);
                toast("记录已删除");
                await loadPeriods();
            } catch (err) {
                toast(err.message, "error");
            }
        }
    });
}

const recordList = $("#periodRecordList");
if (recordList) {
    recordList.addEventListener("click", async (event) => {
        const editBtn = event.target.closest("[data-edit]");
        const delBtn = event.target.closest("[data-del]");
        const endBtn = event.target.closest("[data-end]");

        if (editBtn) {
            const record = recordCache.get(Number(editBtn.dataset.edit));
            if (record) openPeriodForm(record);
            return;
        }

        if (endBtn) {
            const record = recordCache.get(Number(endBtn.dataset.end));
            if (!record) return;
            try {
                await apiSend(`/api/periods/${record.id}`, "PUT", {
                    start_date: record.start_date,
                    end_date: todayISO(),
                    symptoms: record.symptoms,
                    note: record.note,
                });
                toast("这次姨妈结束啦，辛苦你了 🌸");
                await loadPeriods();
            } catch (err) {
                toast(err.message, "error");
            }
            return;
        }

        if (delBtn) {
            const record = recordCache.get(Number(delBtn.dataset.del));
            if (!record) return;
            const ok = await confirmDialog(
                `确定删除 ${monthDay(record.start_date)} 开始的记录吗？删除后就找不回来了。`
            );
            if (!ok) return;
            try {
                await apiDelete(`/api/periods/${record.id}`);
                toast("记录已删除");
                await loadPeriods();
            } catch (err) {
                toast(err.message, "error");
            }
        }
    });
}

const prevBtn = $("#calPrev");
if (prevBtn) {
    prevBtn.addEventListener("click", () => {
        calendarMonth -= 1;
        if (calendarMonth < 0) {
            calendarMonth = 11;
            calendarYear -= 1;
        }
        renderCalendar();
    });
}

const nextBtn = $("#calNext");
if (nextBtn) {
    nextBtn.addEventListener("click", () => {
        calendarMonth += 1;
        if (calendarMonth > 11) {
            calendarMonth = 0;
            calendarYear += 1;
        }
        renderCalendar();
    });
}

const todayBtn = $("#calToday");
if (todayBtn) {
    todayBtn.addEventListener("click", () => {
        const now = new Date();
        calendarYear = now.getFullYear();
        calendarMonth = now.getMonth();
        renderCalendar();
    });
}

const calendarGrid = $("#calendarGrid");
if (calendarGrid) {
    calendarGrid.addEventListener("click", (event) => {
        const cell = event.target.closest(".cal-cell[data-date]");
        if (!cell) return;
        openDayDetail(cell.dataset.date);
    });
}

let resizeTimer = null;
window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(syncPanelHeights, 150);
});

if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => syncPanelHeights());
}

/* ---------- 记录表单 ---------- */

function openPeriodForm(record) {
    const editing = Boolean(record);
    const selected = new Set(record ? record.symptoms : []);
    const chips = (data.symptom_options || [])
        .map(
            (option) => `<button type="button" class="chip ${
                selected.has(option.key) ? "active" : ""
            }" data-symptom="${option.key}">${escapeHtml(option.label)}</button>`
        )
        .join("");

    openModal(
        editing ? "编辑姨妈记录" : "记录这次姨妈",
        `<form class="form" id="periodForm">
            <div class="form-row two">
                <label class="field">
                    <span>开始日期</span>
                    <input type="date" name="start_date" required max="${todayISO()}"
                        value="${record ? record.start_date : todayISO()}">
                </label>
                <label class="field">
                    <span>结束日期（可不填）</span>
                    <input type="date" name="end_date" max="${todayISO()}"
                        value="${record && record.end_date ? record.end_date : ""}">
                </label>
            </div>
            <p class="form-hint">还在经期就先不填结束日期，之后在记录上点「今天结束」即可。</p>

            <div class="field">
                <span>身体感受（可多选）</span>
                <div class="chip-group" id="periodSymptoms">${chips}</div>
            </div>

            <label class="field">
                <span>备注（可选）</span>
                <textarea name="note" rows="2" maxlength="500"
                    placeholder="想记点什么…">${escapeHtml(record ? record.note : "")}</textarea>
            </label>

            <div class="modal-actions">
                <button type="button" class="btn btn-ghost" data-cancel>取消</button>
                <button type="submit" class="btn btn-primary">保存</button>
            </div>
        </form>`,
        {
            onMount(body) {
                const form = body.querySelector("#periodForm");
                form.querySelector("[data-cancel]").addEventListener("click", closeModal);

                body.querySelector("#periodSymptoms").addEventListener("click", (event) => {
                    const chip = event.target.closest("[data-symptom]");
                    if (!chip) return;
                    const chipsAll = body.querySelectorAll("#periodSymptoms .chip");

                    if (chip.dataset.symptom === "none") {
                        chipsAll.forEach((item) => {
                            if (item !== chip) item.classList.remove("active");
                        });
                        chip.classList.toggle("active");
                        return;
                    }

                    const noneChip = body.querySelector(
                        '#periodSymptoms [data-symptom="none"]'
                    );
                    if (noneChip) noneChip.classList.remove("active");
                    chip.classList.toggle("active");
                });

                form.addEventListener("submit", async (event) => {
                    event.preventDefault();

                    const startDate = form.elements.start_date.value;
                    const endDate = form.elements.end_date.value || null;
                    if (endDate && endDate < startDate) {
                        toast("结束日期不能早于开始日期", "error");
                        return;
                    }

                    const symptoms = Array.from(
                        body.querySelectorAll("#periodSymptoms .chip.active")
                    ).map((chip) => chip.dataset.symptom);

                    const payload = {
                        start_date: startDate,
                        end_date: endDate,
                        symptoms,
                        note: form.elements.note.value.trim(),
                    };

                    const submitBtn = form.querySelector('button[type="submit"]');
                    submitBtn.disabled = true;
                    submitBtn.textContent = "保存中…";

                    try {
                        if (editing) {
                            await apiSend(`/api/periods/${record.id}`, "PUT", payload);
                        } else {
                            await apiSend("/api/periods", "POST", payload);
                        }
                        closeModal();
                        toast(editing ? "记录已更新" : "记录好啦，要照顾好自己哦 🌸");
                        await loadPeriods();
                    } catch (err) {
                        toast(err.message, "error");
                        submitBtn.disabled = false;
                        submitBtn.textContent = "保存";
                    }
                });
            },
        }
    );
}

/* ---------- 爱爱表单 ---------- */

function openIntimacyForm(record) {
    const editing = Boolean(record);
    const protectionOptions = intimacyData.protection_options || [];

    const optionsFor = (selected) =>
        [`<option value="">请选择措施</option>`]
            .concat(
                protectionOptions.map(
                    (option) =>
                        `<option value="${option.key}" ${
                            option.key === selected ? "selected" : ""
                        }>${escapeHtml(option.label)}</option>`
                )
            )
            .join("");

    const rowHtml = (event) => `<div class="intimacy-event-row">
        <input type="time" name="event_time" required aria-label="时间点"
            value="${escapeHtml(event.time || "")}">
        <select name="event_protection" required aria-label="避孕措施">
            ${optionsFor(event.protection || "")}
        </select>
        <button type="button" class="icon-btn" data-remove-time
            title="删除这个时间点" aria-label="删除这个时间点">✕</button>
    </div>`;

    const initialEvents =
        record && record.events && record.events.length
            ? record.events
            : [{ time: currentTime(), protection: "" }];

    openModal(
        editing ? "编辑爱爱记录" : "记录爱爱",
        `<form class="form" id="intimacyForm">
            <label class="field">
                <span>日期</span>
                <input type="date" name="date" required max="${todayISO()}"
                    value="${record ? record.date : todayISO()}">
            </label>

            <div class="field">
                <span>时间点和措施</span>
                <div class="intimacy-event-rows" id="intimacyEventRows">
                    ${initialEvents.map(rowHtml).join("")}
                </div>
                <button type="button" class="btn btn-ghost btn-small intimacy-add-time"
                    id="addIntimacyTime">＋ 再加一个时间点</button>
                <p class="form-hint">同一天可以记录多次，每个时间点单独选择措施。</p>
            </div>

            <label class="field">
                <span>备注（可选）</span>
                <textarea name="note" rows="2" maxlength="500"
                    placeholder="只有你们两个人能看到…">${escapeHtml(record ? record.note : "")}</textarea>
            </label>

            <div class="modal-actions">
                <button type="button" class="btn btn-ghost" data-cancel>取消</button>
                <button type="submit" class="btn btn-primary">保存</button>
            </div>
        </form>`,
        {
            onMount(body) {
                const form = body.querySelector("#intimacyForm");
                const rowsBox = body.querySelector("#intimacyEventRows");
                const addTimeBtn = body.querySelector("#addIntimacyTime");

                const refreshRows = () => {
                    const rows = Array.from(rowsBox.children);
                    rows.forEach((row) => {
                        const button = row.querySelector("[data-remove-time]");
                        if (button) button.disabled = rows.length <= 1;
                    });
                    addTimeBtn.disabled = rows.length >= 12;
                    addTimeBtn.textContent =
                        rows.length >= 12 ? "最多 12 个时间点" : "＋ 再加一个时间点";
                };

                const addRow = (event) => {
                    rowsBox.insertAdjacentHTML("beforeend", rowHtml(event));
                    refreshRows();
                    const lastInput = rowsBox.lastElementChild?.querySelector(
                        'input[name="event_time"]'
                    );
                    if (lastInput) lastInput.focus({ preventScroll: true });
                };

                form.querySelector("[data-cancel]").addEventListener("click", closeModal);

                rowsBox.addEventListener("click", (event) => {
                    const button = event.target.closest("[data-remove-time]");
                    if (!button || button.disabled) return;
                    const row = button.closest(".intimacy-event-row");
                    if (row && rowsBox.children.length > 1) {
                        row.remove();
                        refreshRows();
                    }
                });

                addTimeBtn.addEventListener("click", () => {
                    if (rowsBox.children.length >= 12) {
                        toast("一天最多记录 12 个时间点", "error");
                        return;
                    }
                    addRow({ time: currentTime(), protection: "" });
                });

                refreshRows();

                form.addEventListener("submit", async (event) => {
                    event.preventDefault();

                    const rows = Array.from(rowsBox.children).map((row) => ({
                        time: row.querySelector('input[name="event_time"]').value,
                        protection: row.querySelector(
                            'select[name="event_protection"]'
                        ).value,
                    }));

                    if (rows.some((item) => !item.time)) {
                        toast("请填写每个时间点的时间", "error");
                        return;
                    }
                    if (rows.some((item) => !item.protection)) {
                        toast("每个时间点都要选择避孕措施", "error");
                        return;
                    }
                    if (new Set(rows.map((item) => item.time)).size !== rows.length) {
                        toast("有重复的时间点，检查一下时间吧", "error");
                        return;
                    }

                    const payload = {
                        date: form.elements.date.value,
                        events: rows,
                        note: form.elements.note.value.trim(),
                    };

                    const submitBtn = form.querySelector('button[type="submit"]');
                    submitBtn.disabled = true;
                    submitBtn.textContent = "保存中…";

                    try {
                        if (editing) {
                            await apiSend(`/api/intimacy/${record.id}`, "PUT", payload);
                        } else {
                            await apiSend("/api/intimacy", "POST", payload);
                        }
                        closeModal();
                        toast(editing ? "记录已更新" : "记录好啦 💞");
                        await loadPeriods();
                    } catch (err) {
                        toast(err.message, "error");
                        submitBtn.disabled = false;
                        submitBtn.textContent = "保存";
                    }
                });
            },
        }
    );
}
