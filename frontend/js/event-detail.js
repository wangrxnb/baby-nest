// 故事详情弹窗：完整文字 + 全部照片缩略图，点照片看大图

import { escapeHtml, formatDateCN, openModal, openPhotoGallery } from "./ui.js";

export function openEventDetail(item) {
    const photos = item.photos || [];
    const meta = [formatDateCN(item.event_date, { withWeekday: true })];
    if (item.province) meta.push(`🗺️ ${item.province}`);
    if (item.location) meta.push(`📍 ${item.location}`);

    const photoGrid = photos
        .map(
            (photo, index) => `<button type="button" class="detail-photo"
                data-photo-index="${index}" title="查看大图" aria-label="查看第 ${index + 1} 张照片">
                <img src="${photo.thumb_url || photo.url}" alt="${escapeHtml(photo.caption || "照片")}"
                    loading="lazy" decoding="async">
            </button>`
        )
        .join("");

    openModal(
        item.title,
        `<div class="event-detail">
            <p class="event-detail-meta">${escapeHtml(meta.join(" · "))}</p>
            ${
                item.content
                    ? `<p class="event-detail-content">${escapeHtml(item.content)}</p>`
                    : `<p class="event-detail-content event-detail-empty">这次没有写文字，只有照片。</p>`
            }
            ${
                photos.length
                    ? `<div class="event-detail-photos">${photoGrid}</div>
                       <p class="event-detail-hint">共 ${photos.length} 张照片，点照片看大图</p>`
                    : `<p class="event-detail-hint">这次没有照片。</p>`
            }
        </div>`,
        {
            onMount(body) {
                body.addEventListener("click", (event) => {
                    const button = event.target.closest("[data-photo-index]");
                    if (!button) return;
                    openPhotoGallery(photos, Number(button.dataset.photoIndex) || 0);
                });
            },
        }
    );
}
