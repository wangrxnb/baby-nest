// 通用 UI 工具：选择器、转义、弹窗、提示、日期格式化

export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

export function escapeHtml(value = "") {
    return String(value).replace(/[&<>"']/g, (char) => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
    }[char]));
}

export function truncate(text = "", max = 40) {
    const clean = String(text).replace(/\s+/g, " ").trim();
    return clean.length > max ? `${clean.slice(0, max)}…` : clean;
}

/* ---------- Toast ---------- */

const toastEl = $("#toast");
let toastTimer = null;

export function toast(message, type = "ok") {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.classList.toggle("error", type === "error");
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2600);
}

/* ---------- 弹窗 ---------- */

const modalMask = $("#modalMask");
const modalTitle = $("#modalTitle");
const modalBody = $("#modalBody");
const modalCloseBtn = $("#modalClose");
let confirmResolve = null;

function syncBodyLock() {
    const lightbox = $("#lightbox");
    const locked =
        (modalMask && !modalMask.classList.contains("hidden")) ||
        (lightbox && !lightbox.classList.contains("hidden"));
    document.body.style.overflow = locked ? "hidden" : "";
}

export function openModal(title, bodyHtml, { onMount } = {}) {
    modalTitle.textContent = title;
    modalBody.innerHTML = bodyHtml;
    modalMask.classList.remove("hidden");
    syncBodyLock();
    if (onMount) onMount(modalBody);
    setTimeout(() => {
        const first = modalBody.querySelector("input:not([type=hidden]), select, textarea, button");
        if (first) first.focus({ preventScroll: true });
    }, 40);
}

export function closeModal() {
    modalMask.classList.add("hidden");
    modalBody.innerHTML = "";
    syncBodyLock();
    if (confirmResolve) {
        const resolve = confirmResolve;
        confirmResolve = null;
        resolve(false);
    }
}

export function confirmDialog(message, { okText = "删除", cancelText = "再想想", danger = true } = {}) {
    return new Promise((resolve) => {
        confirmResolve = resolve;
        const buttonClass = danger ? "btn btn-danger" : "btn btn-primary";
        openModal(
            "确认一下",
            `<p class="confirm-text">${escapeHtml(message)}</p>
             <div class="modal-actions">
                 <button type="button" class="btn btn-ghost" data-cancel>${escapeHtml(cancelText)}</button>
                 <button type="button" class="${buttonClass}" data-ok>${escapeHtml(okText)}</button>
             </div>`,
            {
                onMount(body) {
                    body.querySelector("[data-cancel]").addEventListener("click", closeModal);
                    body.querySelector("[data-ok]").addEventListener("click", () => {
                        const done = confirmResolve;
                        confirmResolve = null;
                        closeModal();
                        if (done) done(true);
                    });
                },
            }
        );
    });
}

if (modalCloseBtn) modalCloseBtn.addEventListener("click", closeModal);
if (modalMask) {
    modalMask.addEventListener("click", (event) => {
        if (event.target === modalMask) closeModal();
    });
}

/* ---------- 大图 ---------- */

const lightbox = $("#lightbox");
const lightboxImg = $("#lightboxImg");
const lightboxCaption = $("#lightboxCaption");
const lightboxClose = $("#lightboxClose");
const lightboxPrev = $("#lightboxPrev");
const lightboxNext = $("#lightboxNext");
const lightboxCounter = $("#lightboxCounter");

let galleryPhotos = [];
let galleryIndex = 0;

function renderGalleryPhoto() {
    if (!galleryPhotos.length) return;
    const photo = galleryPhotos[galleryIndex];
    const multiple = galleryPhotos.length > 1;

    lightboxImg.src = photo.url;
    lightboxImg.alt = photo.caption || "照片";
    lightboxCaption.textContent = photo.caption || "";
    if (lightboxCounter) {
        lightboxCounter.textContent = multiple
            ? `${galleryIndex + 1} / ${galleryPhotos.length}`
            : "";
    }
    lightboxPrev?.classList.toggle("hidden", !multiple);
    lightboxNext?.classList.toggle("hidden", !multiple);
}

function stepGallery(delta) {
    if (galleryPhotos.length < 2) return;
    galleryIndex = (galleryIndex + delta + galleryPhotos.length) % galleryPhotos.length;
    renderGalleryPhoto();
}

/** 打开一组照片，index 为初始显示的照片序号。 */
export function openPhotoGallery(photos, index = 0) {
    if (!lightbox) return;
    const list = (photos || []).filter((photo) => photo && photo.url);
    if (!list.length) return;
    galleryPhotos = list;
    galleryIndex = Math.min(Math.max(index, 0), list.length - 1);
    renderGalleryPhoto();
    lightbox.classList.remove("hidden");
    syncBodyLock();
}

export function openLightbox(url, caption = "") {
    if (!url) return;
    openPhotoGallery([{ url, caption }], 0);
}

export function closeLightbox() {
    if (!lightbox) return;
    lightbox.classList.add("hidden");
    lightboxImg.src = "";
    lightboxCaption.textContent = "";
    if (lightboxCounter) lightboxCounter.textContent = "";
    galleryPhotos = [];
    galleryIndex = 0;
    syncBodyLock();
}

if (lightboxClose) lightboxClose.addEventListener("click", closeLightbox);
if (lightboxPrev) {
    lightboxPrev.addEventListener("click", (event) => {
        event.stopPropagation();
        stepGallery(-1);
    });
}
if (lightboxNext) {
    lightboxNext.addEventListener("click", (event) => {
        event.stopPropagation();
        stepGallery(1);
    });
}
if (lightbox) {
    lightbox.addEventListener("click", (event) => {
        if (event.target === lightbox) closeLightbox();
    });
}

document.addEventListener("keydown", (event) => {
    const lightboxOpen = lightbox && !lightbox.classList.contains("hidden");
    if (lightboxOpen && event.key === "ArrowLeft") {
        event.preventDefault();
        stepGallery(-1);
        return;
    }
    if (lightboxOpen && event.key === "ArrowRight") {
        event.preventDefault();
        stepGallery(1);
        return;
    }
    if (event.key !== "Escape") return;
    if (lightboxOpen) {
        closeLightbox();
    } else if (modalMask && !modalMask.classList.contains("hidden")) {
        closeModal();
    }
});

/* ---------- 日期 / 农历文案 ---------- */

const WEEKDAYS = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
const LUNAR_MONTHS = ["", "正", "二", "三", "四", "五", "六", "七", "八", "九", "十", "冬", "腊"];
const DIGITS = "一二三四五六七八九十";

export function formatDateCN(iso, { withWeekday = false } = {}) {
    if (!iso) return "";
    const [year, month, day] = iso.split("-").map(Number);
    if (!year || !month || !day) return iso;
    const base = `${year}年${month}月${day}日`;
    if (!withWeekday) return base;
    const weekday = WEEKDAYS[new Date(year, month - 1, day).getDay()];
    return `${base} · ${weekday}`;
}

export function todayISO() {
    const now = new Date();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    return `${now.getFullYear()}-${month}-${day}`;
}

export function lunarMonthName(month) {
    return `${LUNAR_MONTHS[month] || month}月`;
}

export function lunarDayName(day) {
    if (day <= 10) return day === 10 ? "初十" : `初${DIGITS[day - 1]}`;
    if (day < 20) return `十${DIGITS[day - 11]}`;
    if (day === 20) return "二十";
    if (day < 30) return `廿${DIGITS[day - 21]}`;
    return "三十";
}

export function emptyState(emoji, title, sub = "") {
    return `<div class="empty-state">
        <span class="empty-emoji">${emoji}</span>
        <p class="empty-title">${escapeHtml(title)}</p>
        ${sub ? `<p class="empty-sub">${escapeHtml(sub)}</p>` : ""}
    </div>`;
}

/* ---------- 昵称 ---------- */

export function applyCoupleNames(settings) {
    const nameA = $("#nameA");
    const nameB = $("#nameB");
    if (nameA) nameA.textContent = settings.partner_a_name || "我";
    if (nameB) nameB.textContent = settings.partner_b_name || "宝宝";
}

/* ---------- 文件选择预览 ---------- */

export function bindFilePreview(input, previewEl, labelEl) {
    if (!input) return;
    input.addEventListener("change", () => {
        previewEl.innerHTML = "";
        const files = Array.from(input.files || []);
        labelEl.textContent = files.length ? `已选择 ${files.length} 张照片` : "点这里选择照片";

        files.slice(0, 6).forEach((file) => {
            const img = document.createElement("img");
            img.src = URL.createObjectURL(file);
            img.alt = file.name;
            img.addEventListener("load", () => URL.revokeObjectURL(img.src), { once: true });
            previewEl.appendChild(img);
        });
    });
}
