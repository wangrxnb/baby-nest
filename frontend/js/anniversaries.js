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

export async function loadAnniversaries() {
    cache = await apiGet("/api/anniversaries");
    render();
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

function dateLine(item) {
    if (item.calendar_type === "lunar") {
        const next = item.next_date ? ` · 下次 ${formatDateCN(item.next_date)}` : "";
        return `${item.lunar_label}${next}`;
    }
    if (item.recurring) {
        const [, month, day] = item.date.split("-").map(Number);
        const occurrence =
            item.occurrence && item.occurrence > 0 ? ` · 第 ${item.occurrence} 次` : "";
        return `每年 ${month} 月 ${day} 日${occurrence}`;
    }
    const passed = item.days_left !== null && item.days_left < 0 ? " · 已过去" : "";
    return `${formatDateCN(item.date, { withWeekday: true })}${passed}`;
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
            </div>

            <label class="checkbox">
                <input type="checkbox" name="recurring" ${item ? (item.recurring ? "checked" : "") : "checked"} ${isLunar ? "disabled checked" : ""}>
                每年都过一次
            </label>

            <label class="field">
                <span>备注（可选）</span>
                <textarea name="note" rows="2" maxlength="500" placeholder="想记住的小细节…">${escapeHtml(item ? item.note : "")}</textarea>
            </label>

            <p class="form-hint">农历纪念日会每年自动换算成对应的公历日期。</p>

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

                const syncCalendar = () => {
                    const lunar = form.elements.calendar_type.value === "lunar";
                    solarFields.classList.toggle("hidden", lunar);
                    lunarFields.classList.toggle("hidden", !lunar);
                    dateInput.required = !lunar;
                    recurring.disabled = lunar;
                    if (lunar) recurring.checked = true;
                };
                form.querySelectorAll('input[name="calendar_type"]').forEach((radio) => {
                    radio.addEventListener("change", syncCalendar);
                });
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
                        is_leap_month: lunar ? form.elements.is_leap_month.checked : false,
                        recurring: lunar ? true : form.elements.recurring.checked,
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
