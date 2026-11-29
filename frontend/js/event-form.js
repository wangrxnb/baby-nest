// 可复用的「故事」表单：时光轴和旅行地图共用

import { apiDelete, apiSend, apiUpload } from "./api.js";
import {
    bindFilePreview,
    closeModal,
    escapeHtml,
    openModal,
    todayISO,
    toast,
} from "./ui.js";
import { PROVINCES } from "./store.js";

/**
 * 打开故事表单。
 * @param {object}   options
 * @param {object?}  options.event          编辑时传入原事件
 * @param {string?}  options.defaultProvince 新增时预选省份
 * @param {Function?} options.onSaved       保存成功后的回调（receives saved event）
 */
export function openEventForm({ event = null, defaultProvince = "", onSaved = null } = {}) {
    const editing = Boolean(event);
    const selectedProvince = event ? event.province || "" : defaultProvince;
    const existingPhotos = editing ? event.photos || [] : [];

    const provinceOptions = [
        `<option value="">不关联省份</option>`,
        ...PROVINCES.map(
            (province) =>
                `<option value="${province}" ${province === selectedProvince ? "selected" : ""}>${province}</option>`
        ),
    ].join("");

    openModal(
        editing ? "编辑故事" : "记录一个故事",
        `<form class="form" id="eventForm">
            <label class="field">
                <span>标题</span>
                <input name="title" maxlength="80" required placeholder="比如：第一次一起去看海"
                    value="${escapeHtml(event ? event.title : "")}">
            </label>

            <div class="form-row two">
                <label class="field">
                    <span>日期</span>
                    <input type="date" name="event_date" required
                        value="${event ? event.event_date : todayISO()}">
                </label>
                <label class="field">
                    <span>省份（可选）</span>
                    <select name="province">${provinceOptions}</select>
                </label>
            </div>
            <p class="form-hint">关联省份后，这段故事会出现在旅行地图对应的省份里。</p>

            <label class="field">
                <span>地点（可选）</span>
                <input name="location" maxlength="100" placeholder="具体一点，比如：青岛金沙滩"
                    value="${escapeHtml(event ? event.location : "")}">
            </label>

            <label class="field">
                <span>故事</span>
                <textarea name="content" rows="5" maxlength="5000"
                    placeholder="发生了什么？当时是什么心情？">${escapeHtml(event ? event.content : "")}</textarea>
            </label>

            ${
                existingPhotos.length
                    ? `<div class="field" id="existingPhotosField">
                        <span>已有照片（<span id="existingPhotoCount">${existingPhotos.length}</span> 张）</span>
                        <div class="existing-photo-grid" id="existingPhotoGrid">
                            ${existingPhotos
                                .map(
                                    (photo) => `<figure class="existing-photo" data-photo-id="${photo.id}">
                                        <img src="${photo.thumb_url || photo.url}" alt="${escapeHtml(photo.caption || "照片")}"
                                            loading="lazy" decoding="async">
                                        <button type="button" class="existing-photo-del" data-remove-photo="${photo.id}"
                                            aria-label="删除这张照片" title="删除这张照片">×</button>
                                    </figure>`
                                )
                                .join("")}
                        </div>
                        <p class="form-hint">点照片右上角的 × 标记删除，保存后才会真正删除；再点一次可以撤销。</p>
                    </div>`
                    : ""
            }

            <div class="field">
                <span>${editing ? "添加新照片（可选，可多选）" : "照片（可选，可多选）"}</span>
                <label class="file-box">
                    <span class="file-icon">📷</span>
                    <span id="eventFileLabel">点这里选择照片</span>
                    <input type="file" name="photos" accept="image/jpeg,image/png,image/gif,image/webp" multiple>
                </label>
                <div class="file-preview" id="eventFilePreview"></div>
                <p class="form-hint">支持 jpg / png / gif / webp，单张不超过 30MB。手机上一次选太多照片可能卡住，建议分 20～30 张上传。</p>
            </div>

            <div class="modal-actions">
                <button type="button" class="btn btn-ghost" data-cancel>取消</button>
                <button type="submit" class="btn btn-primary">${editing ? "保存" : "记录"}</button>
            </div>
        </form>`,
        {
            onMount(body) {
                const form = body.querySelector("#eventForm");
                const submitBtn = form.querySelector('button[type="submit"]');

                form.querySelector("[data-cancel]").addEventListener("click", closeModal);
                bindFilePreview(
                    form.elements.photos,
                    body.querySelector("#eventFilePreview"),
                    body.querySelector("#eventFileLabel")
                );

                const removedPhotoIds = new Set();
                const existingGrid = body.querySelector("#existingPhotoGrid");
                const existingCount = body.querySelector("#existingPhotoCount");

                if (existingGrid) {
                    existingGrid.addEventListener("click", (event) => {
                        const button = event.target.closest("[data-remove-photo]");
                        if (!button) return;
                        const photoId = Number(button.dataset.removePhoto);
                        const figure = button.closest(".existing-photo");
                        if (!figure) return;

                        if (removedPhotoIds.has(photoId)) {
                            removedPhotoIds.delete(photoId);
                            figure.classList.remove("is-removed");
                            button.textContent = "×";
                            button.title = "删除这张照片";
                            button.setAttribute("aria-label", "删除这张照片");
                        } else {
                            removedPhotoIds.add(photoId);
                            figure.classList.add("is-removed");
                            button.textContent = "↺";
                            button.title = "撤销删除";
                            button.setAttribute("aria-label", "撤销删除");
                        }

                        if (existingCount) {
                            existingCount.textContent = String(
                                existingPhotos.length - removedPhotoIds.size
                            );
                        }
                    });
                }

                form.addEventListener("submit", async (submitEvent) => {
                    submitEvent.preventDefault();

                    const payload = {
                        title: form.elements.title.value.trim(),
                        event_date: form.elements.event_date.value,
                        location: form.elements.location.value.trim(),
                        province: form.elements.province.value,
                        content: form.elements.content.value.trim(),
                    };
                    const files = Array.from(form.elements.photos.files || []);

                    submitBtn.disabled = true;
                    submitBtn.textContent = "保存中…";

                    try {
                        const saved = editing
                            ? await apiSend(`/api/events/${event.id}`, "PUT", payload)
                            : await apiSend("/api/events", "POST", payload);

                        let uploadFailed = 0;
                        for (let index = 0; index < files.length; index += 1) {
                            if (files.length > 1) {
                                submitBtn.textContent = `上传照片 ${index + 1}/${files.length}…`;
                            }
                            const formData = new FormData();
                            formData.append("file", files[index]);
                            formData.append("event_id", String(saved.id));
                            try {
                                await apiUpload("/api/photos", formData);
                            } catch {
                                uploadFailed += 1;
                            }
                        }

                        let deleteFailed = 0;
                        if (removedPhotoIds.size) {
                            submitBtn.textContent = "删除照片…";
                        }
                        for (const photoId of removedPhotoIds) {
                            try {
                                await apiDelete(`/api/photos/${photoId}`);
                            } catch {
                                deleteFailed += 1;
                            }
                        }

                        closeModal();

                        const problems = [];
                        if (uploadFailed) {
                            problems.push(`${uploadFailed} 张照片上传失败`);
                        }
                        if (deleteFailed) {
                            problems.push(`${deleteFailed} 张照片删除失败`);
                        }

                        if (problems.length) {
                            toast(`故事已保存，但${problems.join("，")}`, "error");
                        } else if (!editing && payload.province) {
                            toast(`故事已记录到 ${payload.province} 🗺️`);
                        } else {
                            toast(editing ? "故事已更新" : "故事已记录 📖");
                        }

                        if (typeof onSaved === "function") {
                            try {
                                await onSaved(saved);
                            } catch (err) {
                                toast(err.message, "error");
                            }
                        }
                    } catch (err) {
                        toast(err.message, "error");
                        submitBtn.disabled = false;
                        submitBtn.textContent = editing ? "保存" : "记录";
                    }
                });
            },
        }
    );
}
