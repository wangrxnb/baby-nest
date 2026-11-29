// 纪念日：列表、添加、编辑、删除

import { apiDelete, apiGet, apiSend } from "./api.js";
import {
    $,
    closeModal,
    confirmDialog,
    emptyState,
    escapeHtml,
    formatDateCN,
    lunarDayName,
    lunarMonthName,
    openModal,
    todayISO,
    toast,
} from "./ui.js";
import { CATEGORIES, categoryMeta } from "./store.js";

let cache = [];
let milestoneData = { has_start: false, milestones: [] };

export async function loadAnniversaries() {
    const [anniversaries, milestones] = await Promise.all([
        apiGet("/api/anniversaries"),
        apiGet("/api/milestones"),
    ]);
    cache = anniversaries;
    milestoneData = milestones;
    renderMilestones();
    render();
}

function renderMilestones() {
    const panel = $("#milestonePanel");
    const box = $("#milestoneList");
    if (!panel || !box) return;

    panel.classList.remove("hidden");

    if (!milestoneData.has_start) {
        box.innerHTML = `<p class="milestone-empty">在右上角 ⚙️ 设置里填好「在一起的第一天」，这里就会自动出现 100 天、1000 天和周年里程碑。</p>`;
        return;
    }

    const items = milestoneData.milestones || [];
    if (!items.length) {
        box.innerHTML = `<p class="milestone-empty">暂时没有即将到来的里程碑，去设置里检查一下开始日期吧。</p>`;
        return;
    }

    box.innerHTML = items
        .map((item) => {
            const countdown =
                item.days_left === 0
                    ? `<div class="milestone-count is-today"><strong>就是今天 🎉</strong></div>`
                    : `<div class="milestone-count"><strong>${item.days_left}</strong><span>天后</span></div>`;

            return `<article class="milestone-card">
                <span class="milestone-emoji">${item.emoji || "✨"}</span>
                <div class="milestone-main">
                    <h3>${escapeHtml(item.title)}</h3>
                    <p>${escapeHtml(formatDateCN(item.date, { withWeekday: true }))}</p>
                    ${item.note ? `<span class="milestone-note">${escapeHtml(item.note)}</span>` : ""}
                </div>
                ${countdown}
            </article>`;
        })
        .join("");
}

function render() {
    const box = $("#anniversaryList");
    if (!box) return;

    if (!cache.length) {
        box.innerHTML = emptyState(
            "💝",
            "还没有纪念日",
            "把生日、在一起的日子、每一个重要时刻都放进来吧"
        );
        return;
    }

    box.innerHTML = cache
        .map((item, index) => {
            const meta = categoryMeta(item.category);
            const tags = [];
            tags.push(`<span class="anniv-tag">${meta.emoji} ${meta.label}</span>`);
            tags.push(
                `<span class="anniv-tag">${item.recurring ? "每年" : "一次性"}</span>`
            );

            let countdown = "";
            const age = ageLine(item);
            if (item.days_left === null) {
                countdown = `<div class="anniv-count"><span>日期待确认</span></div>`;
            } else if (item.days_left === 0) {
                countdown = `<div class="anniv-count"><span class="count-today">就是今天 🎉</span></div>`;
            } else if (item.days_left > 0) {
                countdown = `<div class="anniv-count"><strong>${item.days_left}</strong><span>天后</span></div>`;
            } else {
                countdown = `<div class="anniv-count count-past"><strong>${-item.days_left}</strong><span>天前</span></div>`;
            }

            return `<article class="anniversary-card" style="animation-delay:${index * 0.03}s">
                <span class="anniv-emoji">${meta.emoji}</span>
                <div class="anniv-main">
                    <div class="anniv-title-row">
                        <h3 class="anniv-title">${escapeHtml(item.title)}</h3>
                        ${tags.join("")}
                    </div>
                    <p class="anniv-date">${escapeHtml(dateLine(item))}</p>
                    ${age}
                    ${item.note ? `<p class="anniv-note">${escapeHtml(item.note)}</p>` : ""}
                </div>
                ${countdown}
                <div class="anniv-actions">
                    <button type="button" class="icon-btn" data-edit="${item.id}" title="编辑" aria-label="编辑">✏️</button>
                    <button type="button" class="icon-btn" data-del="${item.id}" title="删除" aria-label="删除">🗑️</button>
                </div>
            </article>`;
        })
        .join("");
}

function occurrenceLabel(item) {
    if (!item.occurrence || item.occurrence <= 0) return "";
    return item.category === "birthday"
        ? ` · 第 ${item.occurrence} 个生日`
        : ` · 第 ${item.occurrence} 次`;
}

function dateLine(item) {
    if (item.calendar_type === "lunar") {
        if (!item.recurring) {
            const passed =
                item.days_left !== null && item.days_left < 0 ? " · 已过去" : "";
            return `${item.lunar_label} · ${formatDateCN(item.date, {
                withWeekday: true,
            })}${passed}`;
        }
        const next = item.next_date ? ` · 下次 ${formatDateCN(item.next_date)}` : "";
        return `${item.lunar_label}${next}${occurrenceLabel(item)}`;
    }
    if (item.recurring) {
        const [, month, day] = item.date.split("-").map(Number);
        return `每年 ${month} 月 ${day} 日${occurrenceLabel(item)}`;
    }
    const passed = item.days_left !== null && item.days_left < 0 ? " · 已过去" : "";
    return `${formatDateCN(item.date, { withWeekday: true })}${passed}`;
}

function ageLine(item) {
    if (
        !item.recurring ||
        item.category !== "birthday" ||
        item.age === null ||
        item.age === undefined
    ) {
        return "";
    }
    if (item.age === 0) {
        const text =
            item.days_left === 0
                ? "🎂 今天出生，欢迎来到这个世界"
                : "🎂 还不满 1 岁 · 已过 0 个生日";
        return `<p class="anniv-age">${text}</p>`;
    }
    if (item.days_left === 0) {
        return `<p class="anniv-age">🎂 今天 ${item.age} 岁啦 · 第 ${item.age} 个生日</p>`;
    }
    return `<p class="anniv-age">🎂 现在 ${item.age} 岁 · 已过 ${item.age} 个生日</p>`;
}

/* ---------- 交互 ---------- */

const list = $("#anniversaryList");

if (list) {
    list.addEventListener("click", async (event) => {
        const editBtn = event.target.closest("[data-edit]");
        const delBtn = event.target.closest("[data-del]");

        if (editBtn) {
            const item = cache.find((entry) => entry.id === Number(editBtn.dataset.edit));
            if (item) openAnniversaryForm(item);
            return;
        }

        if (delBtn) {
            const item = cache.find((entry) => entry.id === Number(delBtn.dataset.del));
            if (!item) return;
            const ok = await confirmDialog(`确定删除「${item.title}」吗？删除后就找不回来了。`);
            if (!ok) return;
            try {
                await apiDelete(`/api/anniversaries/${item.id}`);
                toast("纪念日已删除");
                await loadAnniversaries();
            } catch (err) {
                toast(err.message, "error");
            }
        }
    });
}

const addBtn = $("#addAnniversaryBtn");
if (addBtn) addBtn.addEventListener("click", () => openAnniversaryForm(null));

/* ---------- 表单 ---------- */

function openAnniversaryForm(item) {
    const editing = Boolean(item);
    const isLunar = item ? item.calendar_type === "lunar" : false;
    const selectedCategory = item ? item.category : "love";

    const categoryChips = CATEGORIES.map(
        (category) => `<button type="button" class="chip ${category.key === selectedCategory ? "active" : ""}"
            data-category="${category.key}">${category.emoji} ${category.label}</button>`
    ).join("");

    const monthOptions = Array.from({ length: 12 }, (_, index) => {
        const month = index + 1;
        const selected = item && item.lunar_month === month ? "selected" : "";
        return `<option value="${month}" ${selected}>${lunarMonthName(month)}</option>`;
    }).join("");

    const dayOptions = Array.from({ length: 30 }, (_, index) => {
        const day = index + 1;
        const selected = item && item.lunar_day === day ? "selected" : "";
        return `<option value="${day}" ${selected}>${lunarDayName(day)}</option>`;
    }).join("");

    openModal(
        editing ? "编辑纪念日" : "添加纪念日",
        `<form class="form" id="annivForm" data-category="${selectedCategory}">
            <label class="field">
                <span>名称</span>
                <input name="title" maxlength="60" required placeholder="比如：我们在一起的日子"
                    value="${escapeHtml(item ? item.title : "")}">
            </label>

            <div class="field">
                <span>分类</span>
                <div class="chip-group" id="annivCategories">${categoryChips}</div>
            </div>

            <div class="field">
                <span>日期类型</span>
                <div class="segmented">
                    <label><input type="radio" name="calendar_type" value="solar" ${isLunar ? "" : "checked"}><span>公历</span></label>
                    <label><input type="radio" name="calendar_type" value="lunar" ${isLunar ? "checked" : ""}><span>农历</span></label>
                </div>
            </div>

            <div class="field ${isLunar ? "hidden" : ""}" id="solarFields">
                <span>公历日期</span>
                <input type="date" name="date" value="${item && item.calendar_type === "solar" ? item.date : todayISO()}">
            </div>

            <div class="field ${isLunar ? "" : "hidden"}" id="lunarFields">
                <span>农历日期</span>
                <div class="field-row">
                    <select name="lunar_month">${monthOptions}</select>
                    <select name="lunar_day">${dayOptions}</select>
                    <label class="checkbox"><input type="checkbox" name="is_leap_month" ${item && item.is_leap_month ? "checked" : ""}> 闰月</label>
                </div>
                <label class="field">
                    <span>农历年份（出生 / 开始，可选）</span>
                    <input type="number" name="lunar_year" min="1900" max="${new Date().getFullYear()}"
                        step="1" inputmode="numeric" placeholder="比如 1998"
                        value="${item && item.lunar_year ? item.lunar_year : ""}">
                </label>
                <p class="form-hint">分类选「🎂 生日」并填写出生年份后，卡片会显示现在几岁、已经过了多少个生日。</p>
            </div>

            <label class="checkbox">
                <input type="checkbox" name="recurring" ${item ? (item.recurring ? "checked" : "") : "checked"}>
                每年都过一次
            </label>

            <p class="form-hint" id="annivRecurringHint"></p>

            <label class="field">
                <span>备注（可选）</span>
                <textarea name="note" rows="2" maxlength="500" placeholder="想记住的小细节…">${escapeHtml(item ? item.note : "")}</textarea>
            </label>

            <div class="modal-actions">
                <button type="button" class="btn btn-ghost" data-cancel>取消</button>
                <button type="submit" class="btn btn-primary">保存</button>
            </div>
        </form>`,
        {
            onMount(body) {
                const form = body.querySelector("#annivForm");

                form.querySelector("[data-cancel]").addEventListener("click", closeModal);

                body.querySelector("#annivCategories").addEventListener("click", (event) => {
                    const chip = event.target.closest("[data-category]");
                    if (!chip) return;
                    body.querySelectorAll("#annivCategories .chip").forEach((entry) => {
                        entry.classList.toggle("active", entry === chip);
                    });
                    form.dataset.category = chip.dataset.category;
                });

                const solarFields = body.querySelector("#solarFields");
                const lunarFields = body.querySelector("#lunarFields");
                const recurring = form.elements.recurring;
                const dateInput = form.elements.date;
                const recurringHint = body.querySelector("#annivRecurringHint");

                const updateRecurringHint = () => {
                    const lunar = form.elements.calendar_type.value === "lunar";
                    if (lunar) {
                        recurringHint.textContent = recurring.checked
                            ? "农历纪念日会每年自动换算成对应的公历日期；填写年份后会显示年龄和已过生日数。"
                            : "只过一次的农历纪念日：填了年份就记录那一年的公历日期，没填则按最近一次记录。";
                    } else {
                        recurringHint.textContent = recurring.checked
                            ? "每年自动循环，下一次日期会自动计算。"
                            : "只记录这一次，不会每年重复。";
                    }
                };

                const syncCalendar = () => {
                    const lunar = form.elements.calendar_type.value === "lunar";
                    solarFields.classList.toggle("hidden", lunar);
                    lunarFields.classList.toggle("hidden", !lunar);
                    dateInput.required = !lunar;
                    updateRecurringHint();
                };
                form.querySelectorAll('input[name="calendar_type"]').forEach((radio) => {
                    radio.addEventListener("change", syncCalendar);
                });
                recurring.addEventListener("change", updateRecurringHint);
                syncCalendar();

                form.addEventListener("submit", async (event) => {
                    event.preventDefault();
                    const lunar = form.elements.calendar_type.value === "lunar";
                    const payload = {
                        title: form.elements.title.value.trim(),
                        calendar_type: lunar ? "lunar" : "solar",
                        date: lunar ? "" : form.elements.date.value,
                        lunar_month: lunar ? Number(form.elements.lunar_month.value) : null,
                        lunar_day: lunar ? Number(form.elements.lunar_day.value) : null,
                        lunar_year:
                            lunar && form.elements.lunar_year.value
                                ? Number(form.elements.lunar_year.value)
                                : null,
                        is_leap_month: lunar ? form.elements.is_leap_month.checked : false,
                        recurring: form.elements.recurring.checked,
                        category: form.dataset.category || "other",
                        note: form.elements.note.value.trim(),
                    };

                    const submitBtn = form.querySelector('button[type="submit"]');
                    submitBtn.disabled = true;
                    submitBtn.textContent = "保存中…";

                    try {
                        if (editing) {
                            await apiSend(`/api/anniversaries/${item.id}`, "PUT", payload);
                        } else {
                            await apiSend("/api/anniversaries", "POST", payload);
                        }
                        closeModal();
                        toast(editing ? "纪念日已更新" : "纪念日已添加 💝");
                        await loadAnniversaries();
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
