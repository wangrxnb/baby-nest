// 时光轴：故事列表、添加、编辑、删除，支持配图

import { apiDelete, apiGet } from "./api.js";
import {
    $,
    confirmDialog,
    emptyState,
    escapeHtml,
    formatDateCN,
    openPhotoGallery,
    toast,
} from "./ui.js";
import { openEventForm } from "./event-form.js";
import { openEventDetail } from "./event-detail.js";

const PREVIEW_PHOTO_LIMIT = 6;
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
            const allPhotos = item.photos || [];
            const photos = allPhotos
                .slice(0, PREVIEW_PHOTO_LIMIT)
                .map(
                    (photo, photoIndex) => `<img src="${photo.thumb_url || photo.url}" alt="${escapeHtml(photo.caption || "照片")}"
                        data-photo-index="${photoIndex}" loading="lazy" decoding="async"
                        title="点击查看大图">`
                )
                .join("");
            const moreCount = allPhotos.length - PREVIEW_PHOTO_LIMIT;
            const more =
                moreCount > 0
                    ? `<button type="button" class="timeline-more" data-more-photos="${item.id}"
                        title="查看全部 ${allPhotos.length} 张照片">
                        <strong>+${moreCount}</strong><span>查看全部</span>
                    </button>`
                    : "";

            return `<div class="timeline-item" data-event-id="${item.id}" style="animation-delay:${Math.min(index, 6) * 0.04}s">
                <article class="timeline-card">
                    <div class="timeline-date">
                        <span>${escapeHtml(formatDateCN(item.event_date, { withWeekday: true }))}</span>
                        ${item.province ? `<span class="timeline-location timeline-province">🗺️ ${escapeHtml(item.province)}</span>` : ""}
                        ${item.location ? `<span class="timeline-location">📍 ${escapeHtml(item.location)}</span>` : ""}
                    </div>
                    <h3>${escapeHtml(item.title)}</h3>
                    ${item.content ? `<p class="timeline-content">${escapeHtml(item.content)}</p>` : ""}
                    ${photos || more ? `<div class="timeline-photos">${photos}${more}</div>` : ""}
                    <button type="button" class="story-detail-link" data-detail="${item.id}">查看详情 →</button>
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
            const item = cache.find(
                (entry) => entry.id === Number(photoImg.closest(".timeline-item")?.dataset.eventId)
            );
            if (item) {
                openPhotoGallery(item.photos || [], Number(photoImg.dataset.photoIndex) || 0);
            }
            return;
        }

        const moreBtn = event.target.closest("[data-more-photos]");
        if (moreBtn) {
            const item = cache.find(
                (entry) => entry.id === Number(moreBtn.dataset.morePhotos)
            );
            if (item) openEventDetail(item);
            return;
        }

        const detailBtn = event.target.closest("[data-detail]");
        if (detailBtn) {
            const item = cache.find(
                (entry) => entry.id === Number(detailBtn.dataset.detail)
            );
            if (item) openEventDetail(item);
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
