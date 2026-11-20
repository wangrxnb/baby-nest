// 时光轴：故事列表、添加、编辑、删除，支持配图

import { apiDelete, apiGet } from "./api.js";
import {
    $,
    confirmDialog,
    emptyState,
    escapeHtml,
    formatDateCN,
    openLightbox,
    toast,
} from "./ui.js";
import { openEventForm } from "./event-form.js";

let cache = [];

export async function loadTimeline() {
    cache = await apiGet("/api/events");
    render();
}

function render() {
    const box = $("#timelineList");
    if (!box) return;

    if (!cache.length) {
        box.innerHTML = emptyState(
            "📖",
            "还没有故事",
            "第一次见面、第一次旅行、第一次吵架和好……都值得记下来"
        );
        return;
    }

    box.innerHTML = cache
        .map((item, index) => {
            const photos = (item.photos || [])
                .map(
                    (photo) => `<img src="${photo.url}" alt="${escapeHtml(photo.caption || "照片")}"
                        data-full="${photo.url}" data-caption="${escapeHtml(photo.caption || "")}"
                        loading="lazy" title="点击查看大图">`
                )
                .join("");

            return `<div class="timeline-item" style="animation-delay:${Math.min(index, 6) * 0.04}s">
                <article class="timeline-card">
                    <div class="timeline-date">
                        <span>${escapeHtml(formatDateCN(item.event_date, { withWeekday: true }))}</span>
                        ${item.province ? `<span class="timeline-location timeline-province">🗺️ ${escapeHtml(item.province)}</span>` : ""}
                        ${item.location ? `<span class="timeline-location">📍 ${escapeHtml(item.location)}</span>` : ""}
                    </div>
                    <h3>${escapeHtml(item.title)}</h3>
                    ${item.content ? `<p class="timeline-content">${escapeHtml(item.content)}</p>` : ""}
                    ${photos ? `<div class="timeline-photos">${photos}</div>` : ""}
                    <div class="timeline-actions">
                        <button type="button" class="icon-btn" data-edit="${item.id}" title="编辑" aria-label="编辑">✏️</button>
                        <button type="button" class="icon-btn" data-del="${item.id}" title="删除" aria-label="删除">🗑️</button>
                    </div>
                </article>
            </div>`;
        })
        .join("");
}

/* ---------- 交互 ---------- */

const list = $("#timelineList");

if (list) {
    list.addEventListener("click", async (event) => {
        const photoImg = event.target.closest(".timeline-photos img");
        if (photoImg) {
            openLightbox(photoImg.dataset.full, photoImg.dataset.caption || "");
            return;
        }

        const editBtn = event.target.closest("[data-edit]");
        if (editBtn) {
            const item = cache.find((entry) => entry.id === Number(editBtn.dataset.edit));
            if (item) openEventForm({ event: item, onSaved: loadTimeline });
            return;
        }

        const delBtn = event.target.closest("[data-del]");
        if (delBtn) {
            const item = cache.find((entry) => entry.id === Number(delBtn.dataset.del));
            if (!item) return;
            const ok = await confirmDialog(
                `确定删除「${item.title}」吗？故事里的照片也会一起删除。`
            );
            if (!ok) return;
            try {
                await apiDelete(`/api/events/${item.id}`);
                toast("故事已删除");
                await loadTimeline();
            } catch (err) {
                toast(err.message, "error");
            }
        }
    });
}

const addBtn = $("#addEventBtn");
if (addBtn) addBtn.addEventListener("click", () => openEventForm({ onSaved: loadTimeline }));
