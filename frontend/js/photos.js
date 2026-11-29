// 照片墙：上传、浏览大图、删除

import { apiDelete, apiGet, apiUpload } from "./api.js";
import {
    $,
    bindFilePreview,
    closeModal,
    confirmDialog,
    emptyState,
    escapeHtml,
    openLightbox,
    openModal,
    toast,
} from "./ui.js";

let cache = [];

export async function loadPhotos() {
    cache = await apiGet("/api/photos");
    render();
}

function render() {
    const grid = $("#photoGrid");
    if (!grid) return;

    if (!cache.length) {
        grid.innerHTML = emptyState(
            "📷",
            "照片墙还是空的",
            "上传第一张照片，把这里挂满我们的笑脸吧"
        );
        return;
    }

    grid.innerHTML = cache
        .map(
            (photo) => `<figure class="photo-card" data-photo-id="${photo.id}">
                <img src="${photo.thumb_url || photo.url}" alt="${escapeHtml(photo.caption || "照片")}" loading="lazy" decoding="async">
                <figcaption class="photo-caption">${escapeHtml(photo.caption || "")}</figcaption>
                <button type="button" class="photo-del" data-del="${photo.id}" aria-label="删除照片" title="删除照片">✕</button>
            </figure>`
        )
        .join("");
}

/* ---------- 交互 ---------- */

const grid = $("#photoGrid");

if (grid) {
    grid.addEventListener("click", async (event) => {
        const delBtn = event.target.closest("[data-del]");
        if (delBtn) {
            const photo = cache.find((entry) => entry.id === Number(delBtn.dataset.del));
            if (!photo) return;
            const ok = await confirmDialog("确定删除这张照片吗？删除后就找不回来了。");
            if (!ok) return;
            try {
                await apiDelete(`/api/photos/${photo.id}`);
                toast("照片已删除");
                await loadPhotos();
            } catch (err) {
                toast(err.message, "error");
            }
            return;
        }

        const card = event.target.closest("[data-photo-id]");
        if (card) {
            const photo = cache.find((entry) => entry.id === Number(card.dataset.photoId));
            if (photo) openLightbox(photo.url, photo.caption);
        }
    });
}

const addBtn = $("#addPhotoBtn");
if (addBtn) addBtn.addEventListener("click", openPhotoForm);

/* ---------- 上传表单 ---------- */

function openPhotoForm() {
    openModal(
        "上传照片",
        `<form class="form" id="photoForm">
            <div class="field">
                <span>选择照片（可多选）</span>
                <label class="file-box">
                    <span class="file-icon">🖼️</span>
                    <span id="photoFileLabel">点这里选择照片</span>
                    <input type="file" name="files" accept="image/jpeg,image/png,image/gif,image/webp" multiple>
                </label>
                <div class="file-preview" id="photoFilePreview"></div>
            </div>

            <label class="field">
                <span>一句话描述（可选）</span>
                <input name="caption" maxlength="200" placeholder="比如：第一次一起看海">
            </label>

            <p class="form-hint">支持 jpg / png / gif / webp，单张不超过 30MB。手机上一次选太多照片可能卡住，建议分 20～30 张上传。</p>

            <div class="modal-actions">
                <button type="button" class="btn btn-ghost" data-cancel>取消</button>
                <button type="submit" class="btn btn-primary">上传</button>
            </div>
        </form>`,
        {
            onMount(body) {
                const form = body.querySelector("#photoForm");
                const submitBtn = form.querySelector('button[type="submit"]');

                form.querySelector("[data-cancel]").addEventListener("click", closeModal);
                bindFilePreview(
                    form.elements.files,
                    body.querySelector("#photoFilePreview"),
                    body.querySelector("#photoFileLabel")
                );

                form.addEventListener("submit", async (event) => {
                    event.preventDefault();
                    const files = Array.from(form.elements.files.files || []);
                    const caption = form.elements.caption.value.trim();

                    if (!files.length) {
                        toast("先选几张照片吧 📷", "error");
                        return;
                    }

                    submitBtn.disabled = true;
                    let success = 0;
                    let failed = 0;

                    for (let index = 0; index < files.length; index += 1) {
                        submitBtn.textContent = `上传中 ${index + 1}/${files.length}…`;
                        const formData = new FormData();
                        formData.append("file", files[index]);
                        formData.append("caption", caption);
                        try {
                            await apiUpload("/api/photos", formData);
                            success += 1;
                        } catch {
                            failed += 1;
                        }
                    }

                    closeModal();
                    if (success) {
                        toast(`成功上传 ${success} 张照片 📸`);
                    }
                    if (failed) {
                        toast(`${failed} 张照片上传失败，可能是格式或大小不支持`, "error");
                    }
                    await loadPhotos();
                });
            },
        }
    );
}
