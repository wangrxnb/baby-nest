// 旅行地图：中国地图上点亮去过的省份，查看/记录旅程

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
import { PROVINCES } from "./store.js";
import { openEventForm } from "./event-form.js";
import { openEventDetail } from "./event-detail.js";

const MAP_URL = "/vendor/china.json";
const VISIT_COLORS = ["#FFE3BC", "#FFCE8F", "#FFB463", "#F6924D", "#EC743A"];
const PREVIEW_PHOTO_LIMIT = 6;

let chart = null;
let geoLoaded = false;
let geoLoading = null;
let selectedProvince = "";
let latestProvinces = new Map();
let panelCache = [];
let panelRequestId = 0;

export async function loadMap() {
    const data = await apiGet("/api/travel-map");

    latestProvinces = new Map(
        (data.provinces || []).map((item) => [item.province, item.count])
    );
    renderSummary(data);
    renderChips(data.provinces || []);

    await ensureChart();
    updateChart();

    if (selectedProvince) {
        await selectProvince(selectedProvince, { fromChip: true });
    } else {
        renderPlaceholder();
    }
}

async function ensureChart() {
    if (!window.echarts) {
        throw new Error("地图组件没有加载出来，刷新页面再试试");
    }

    if (!geoLoaded) {
        if (!geoLoading) {
            geoLoading = fetch(MAP_URL)
                .then((response) => {
                    if (!response.ok) throw new Error("地图数据加载失败");
                    return response.json();
                })
                .then((geoJson) => {
                    window.echarts.registerMap("china", geoJson);
                    geoLoaded = true;
                })
                .finally(() => {
                    geoLoading = null;
                });
        }
        await geoLoading;
    }

    if (!chart) {
        chart = window.echarts.init($("#chinaMap"));
        chart.on("click", (params) => {
            if (PROVINCES.includes(params.name)) {
                selectProvince(params.name);
            }
        });
        window.addEventListener("resize", () => {
            const container = $("#chinaMap");
            if (chart && container && container.offsetParent) chart.resize();
        });
    }

    requestAnimationFrame(() => chart.resize());
}

function provinceColor(count) {
    return VISIT_COLORS[Math.min(VISIT_COLORS.length - 1, count - 1)];
}

function updateChart() {
    if (!chart) return;

    const seriesData = PROVINCES.map((name) => {
        const count = latestProvinces.get(name) || 0;
        if (!count) {
            return { name, value: 0 };
        }
        return {
            name,
            value: count,
            itemStyle: { areaColor: provinceColor(count) },
            label: {
                show: true,
                color: "#5A3E2B",
                fontSize: 9,
                lineHeight: 12,
                formatter: `${name}\n${count} 段`,
            },
        };
    });

    chart.setOption(
        {
            animationDuration: 500,
            tooltip: {
                trigger: "item",
                backgroundColor: "rgba(255, 253, 248, 0.96)",
                borderColor: "rgba(255, 176, 103, 0.45)",
                borderWidth: 1,
                padding: [8, 12],
                textStyle: { color: "#5A3E2B", fontSize: 12 },
                formatter: (params) => {
                    if (!PROVINCES.includes(params.name)) return "";
                    const count = latestProvinces.get(params.name) || 0;
                    const detail = count
                        ? `${count} 段旅程 · 点击查看`
                        : "还没去过 · 点击记录";
                    return `<strong>${escapeHtml(params.name)}</strong><br/>${detail}`;
                },
            },
            series: [
                {
                    type: "map",
                    map: "china",
                    roam: false,
                    selectedMode: "single",
                    zoom: 1.06,
                    layoutCenter: ["50%", "50%"],
                    layoutSize: "102%",
                    itemStyle: {
                        areaColor: "#FFF4E4",
                        borderColor: "#FFFDF8",
                        borderWidth: 1.2,
                    },
                    label: { show: false },
                    emphasis: {
                        label: {
                            show: true,
                            color: "#5A3E2B",
                            fontSize: 10,
                        },
                        itemStyle: { areaColor: "#FFC46B" },
                    },
                    select: {
                        label: { show: true, color: "#FFFFFF", fontSize: 10 },
                        itemStyle: { areaColor: "#F2753B" },
                    },
                    data: seriesData,
                },
            ],
        },
        true
    );

    if (selectedProvince) {
        chart.dispatchAction({ type: "select", name: selectedProvince });
    }
}

function renderSummary(data) {
    const box = $("#mapSummary");
    if (!box) return;
    box.innerHTML = `已点亮 <strong>${data.province_count || 0}</strong> 个省份 ·
        <strong>${data.story_count || 0}</strong> 段旅程`;
}

function renderChips(provinces) {
    const box = $("#mapProvinceChips");
    if (!box) return;
    box.innerHTML = provinces
        .map(
            (item) =>
                `<button type="button" class="province-chip ${item.province === selectedProvince ? "active" : ""}"
                    data-province="${escapeHtml(item.province)}">${escapeHtml(item.province)} · ${item.count}</button>`
        )
        .join("");
}

const chipsBox = $("#mapProvinceChips");
if (chipsBox) {
    chipsBox.addEventListener("click", (event) => {
        const chip = event.target.closest("[data-province]");
        if (chip) selectProvince(chip.dataset.province);
    });
}

/* ---------- 省份面板 ---------- */

async function selectProvince(province, { fromChip = false } = {}) {
    if (!PROVINCES.includes(province)) return;

    const previous = selectedProvince;
    selectedProvince = province;

    if (chart) {
        if (previous && previous !== province) {
            chart.dispatchAction({ type: "unselect", name: previous });
        }
        chart.dispatchAction({ type: "select", name: province });
    }

    document.querySelectorAll(".province-chip").forEach((chip) => {
        chip.classList.toggle("active", chip.dataset.province === province);
    });

    const requestId = ++panelRequestId;
    const card = $("#provinceCard");
    if (card) {
        card.innerHTML = `<div class="province-loading"><span class="empty-emoji">🗺️</span><p>正在翻找 ${escapeHtml(province)} 的回忆…</p></div>`;
    }

    try {
        const events = await apiGet(`/api/events?province=${encodeURIComponent(province)}`);
        if (requestId !== panelRequestId) return;
        panelCache = events;
        renderProvincePanel(province, events);
    } catch (err) {
        if (requestId !== panelRequestId) return;
        toast(err.message, "error");
    }

    if (!fromChip && card) {
        card.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
}

function renderPlaceholder() {
    const card = $("#provinceCard");
    if (!card) return;
    card.innerHTML = `<div class="province-placeholder">
        <span class="empty-emoji">🗺️</span>
        <p class="empty-title">点一下地图上的省份</p>
        <p class="empty-sub">看看我们在那里的故事，或者记录一段新的旅程</p>
    </div>`;
}

function renderProvincePanel(province, events) {
    const card = $("#provinceCard");
    if (!card) return;

    const stories = events.length
        ? events.map(renderStory).join("")
        : emptyState("✈️", "这里还没有故事", "点右上角「记录趣事」，写下你们在这里的第一次");

    card.innerHTML = `<div class="province-head">
            <div>
                <h2>${escapeHtml(province)}</h2>
                <p>${events.length ? `记录着 ${events.length} 段旅程` : "还没有留下足迹"}</p>
            </div>
            <button type="button" class="btn btn-primary btn-sm" id="addProvinceStory">＋ 记录趣事</button>
        </div>
        <div class="province-stories">${stories}</div>`;

    card.querySelector("#addProvinceStory").addEventListener("click", () => {
        openEventForm({
            defaultProvince: province,
            onSaved: async (saved) => {
                // 用户可能把故事改到别的省份，面板跟着跳过去
                if (saved.province) selectedProvince = saved.province;
                await loadMap();
            },
        });
    });
}

function renderStory(item) {
    const allPhotos = item.photos || [];
    const photos = allPhotos
        .slice(0, PREVIEW_PHOTO_LIMIT)
        .map(
            (photo, photoIndex) => `<img src="${photo.thumb_url || photo.url}" alt="${escapeHtml(photo.caption || "照片")}"
                data-photo-index="${photoIndex}" data-event-id="${item.id}"
                loading="lazy" decoding="async" title="点击查看大图">`
        )
        .join("");
    const moreCount = allPhotos.length - PREVIEW_PHOTO_LIMIT;
    const more =
        moreCount > 0
            ? `<button type="button" class="story-more" data-more-photos="${item.id}"
                title="查看全部 ${allPhotos.length} 张照片">
                <strong>+${moreCount}</strong><span>查看全部</span>
            </button>`
            : "";

    return `<article class="travel-story">
        <div class="story-head">
            <span>${escapeHtml(formatDateCN(item.event_date))}</span>
            ${item.location ? `<span class="story-loc">📍 ${escapeHtml(item.location)}</span>` : ""}
            <div class="story-actions">
                <button type="button" class="icon-btn" data-edit="${item.id}" title="编辑" aria-label="编辑">✏️</button>
                <button type="button" class="icon-btn" data-del="${item.id}" title="删除" aria-label="删除">🗑️</button>
            </div>
        </div>
        <h3>${escapeHtml(item.title)}</h3>
        ${item.content ? `<p class="story-content">${escapeHtml(item.content)}</p>` : ""}
        ${photos || more ? `<div class="story-photos">${photos}${more}</div>` : ""}
        <button type="button" class="story-detail-link" data-detail="${item.id}">查看详情 →</button>
    </article>`;
}

const provinceCard = $("#provinceCard");
if (provinceCard) {
    provinceCard.addEventListener("click", async (event) => {
        const photoImg = event.target.closest(".story-photos img");
        if (photoImg) {
            const item = panelCache.find(
                (entry) => entry.id === Number(photoImg.dataset.eventId)
            );
            if (item) {
                openPhotoGallery(item.photos || [], Number(photoImg.dataset.photoIndex) || 0);
            }
            return;
        }

        const moreBtn = event.target.closest("[data-more-photos]");
        if (moreBtn) {
            const item = panelCache.find(
                (entry) => entry.id === Number(moreBtn.dataset.morePhotos)
            );
            if (item) openEventDetail(item);
            return;
        }

        const detailBtn = event.target.closest("[data-detail]");
        if (detailBtn) {
            const item = panelCache.find(
                (entry) => entry.id === Number(detailBtn.dataset.detail)
            );
            if (item) openEventDetail(item);
            return;
        }

        const editBtn = event.target.closest("[data-edit]");
        if (editBtn) {
            const item = panelCache.find((entry) => entry.id === Number(editBtn.dataset.edit));
            if (item) {
                openEventForm({
                    event: item,
                    defaultProvince: selectedProvince,
                    onSaved: async (saved) => {
                        if (saved.province) selectedProvince = saved.province;
                        await loadMap();
                    },
                });
            }
            return;
        }

        const delBtn = event.target.closest("[data-del]");
        if (delBtn) {
            const item = panelCache.find((entry) => entry.id === Number(delBtn.dataset.del));
            if (!item) return;
            const ok = await confirmDialog(
                `确定删除「${item.title}」吗？故事里的照片也会一起删除。`
            );
            if (!ok) return;
            try {
                await apiDelete(`/api/events/${item.id}`);
                toast("故事已删除");
                await loadMap();
            } catch (err) {
                toast(err.message, "error");
            }
        }
    });
}
