// 应用入口：登录、路由、设置、Service Worker

import { apiGet, apiSend } from "./api.js";
import { $, applyCoupleNames, closeModal, escapeHtml, openModal, toast } from "./ui.js";
import { state } from "./store.js";
import { loadHome } from "./home.js";
import { loadAnniversaries } from "./anniversaries.js";
import { loadPeriods } from "./periods.js";
import { loadTimeline } from "./timeline.js";
import { loadMap } from "./map.js";
import { loadPhotos } from "./photos.js";

const views = {
    home: { el: $("#view-home"), load: loadHome },
    anniversaries: { el: $("#view-anniversaries"), load: loadAnniversaries },
    periods: { el: $("#view-periods"), load: loadPeriods },
    timeline: { el: $("#view-timeline"), load: loadTimeline },
    map: { el: $("#view-map"), load: loadMap },
    photos: { el: $("#view-photos"), load: loadPhotos },
};

let appStarted = false;
let activeView = null;

function currentRoute() {
    return location.hash.replace("#", "") || "home";
}

async function showView(name) {
    const view = views[name] ? name : "home";
    activeView = view;

    Object.entries(views).forEach(([key, entry]) => {
        entry.el?.classList.toggle("hidden", key !== view);
    });
    document.querySelectorAll("[data-view-link]").forEach((link) => {
        link.classList.toggle("active", link.dataset.viewLink === view);
    });

    try {
        await views[view].load();
    } catch (err) {
        toast(err.message, "error");
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
}

/* ---------- 登录 ---------- */

function showLogin() {
    appStarted = false;
    const overlay = $("#loginOverlay");
    if (overlay) overlay.classList.remove("hidden");
    document.body.style.overflow = "hidden";
    setTimeout(() => {
        const input = $("#loginPassword");
        if (input) input.focus({ preventScroll: true });
    }, 80);
}

function hideLogin() {
    const overlay = $("#loginOverlay");
    if (overlay) overlay.classList.add("hidden");
    document.body.style.overflow = "";
}

async function enterApp() {
    try {
        const settings = await apiGet("/api/settings");
        state.settings = settings;
        applyCoupleNames(settings);
    } catch (err) {
        showLogin();
        return;
    }
    appStarted = true;
    await showView(currentRoute());
}

const loginForm = $("#loginForm");

if (loginForm) {
    loginForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const passwordInput = $("#loginPassword");
        const errorEl = $("#loginError");
        const submitBtn = $("#loginSubmit");
        const password = passwordInput.value.trim();

        if (!password) {
            errorEl.textContent = "暗号不能为空哦";
            return;
        }

        errorEl.textContent = "";
        submitBtn.disabled = true;
        submitBtn.textContent = "开门中…";

        try {
            await apiSend("/api/auth/login", "POST", { password });
            passwordInput.value = "";
            hideLogin();
            toast("欢迎回家 🏡");
            await enterApp();
        } catch (err) {
            errorEl.textContent = err.message;
            const card = $(".login-card");
            if (card) {
                card.classList.remove("shake");
                void card.offsetWidth;
                card.classList.add("shake");
            }
        } finally {
            submitBtn.disabled = false;
            submitBtn.textContent = "进屋 →";
        }
    });
}

window.addEventListener("baby-nest:auth-required", showLogin);

/* ---------- 设置 ---------- */

const settingsBtn = $("#settingsBtn");
if (settingsBtn) settingsBtn.addEventListener("click", openSettings);

function openSettings() {
    openModal(
        "小窝设置",
        `<form class="form" id="settingsForm">
            <div class="form-row two">
                <label class="field">
                    <span>我的昵称</span>
                    <input name="partner_a_name" maxlength="20"
                        value="${escapeHtml(state.settings.partner_a_name || "我")}">
                </label>
                <label class="field">
                    <span>TA 的昵称</span>
                    <input name="partner_b_name" maxlength="20"
                        value="${escapeHtml(state.settings.partner_b_name || "宝宝")}">
                </label>
            </div>

            <label class="field">
                <span>我们在一起的第一天</span>
                <input type="date" name="together_since"
                    value="${escapeHtml(state.settings.together_since || "")}">
            </label>
            <p class="form-hint">设置后，首页会从这一天开始实时计时，纪念日页还会自动显示 100 天、周年等里程碑。</p>
            <p class="form-hint">想换进门暗号？修改服务器上的 <code>.env</code> 里的 <code>APP_PASSWORD</code> 后重启服务即可。</p>

            <div class="backup-box">
                <div class="backup-info">
                    <strong>💾 一键备份</strong>
                    <p>把数据库和所有照片打包成 zip 下载，压缩包里附有恢复说明。</p>
                </div>
                <button type="button" class="btn btn-ghost" id="exportBackupBtn">导出备份</button>
            </div>

            <div class="modal-actions settings-actions">
                <button type="button" class="btn btn-ghost" id="logoutBtn">退出登录</button>
                <span class="settings-spacer"></span>
                <button type="button" class="btn btn-ghost" data-cancel>取消</button>
                <button type="submit" class="btn btn-primary">保存设置</button>
            </div>
        </form>`,
        {
            onMount(body) {
                const form = body.querySelector("#settingsForm");
                const submitBtn = form.querySelector('button[type="submit"]');

                form.querySelector("[data-cancel]").addEventListener("click", closeModal);

                form.querySelector("#exportBackupBtn").addEventListener("click", () => {
                    toast("正在打包备份，准备好后会自动下载～");
                    const link = document.createElement("a");
                    link.href = "/api/backup/export";
                    link.download = "";
                    document.body.appendChild(link);
                    link.click();
                    link.remove();
                });

                form.querySelector("#logoutBtn").addEventListener("click", async () => {
                    try {
                        await apiSend("/api/auth/logout", "POST", {});
                    } catch {
                        // 忽略退出接口错误，直接刷新回登录页
                    }
                    location.reload();
                });

                form.addEventListener("submit", async (event) => {
                    event.preventDefault();
                    submitBtn.disabled = true;
                    submitBtn.textContent = "保存中…";
                    try {
                        const settings = await apiSend("/api/settings", "PUT", {
                            together_since: form.elements.together_since.value,
                            partner_a_name: form.elements.partner_a_name.value.trim(),
                            partner_b_name: form.elements.partner_b_name.value.trim(),
                        });
                        state.settings = settings;
                        applyCoupleNames(settings);
                        closeModal();
                        toast("设置保存好啦 🏡");
                        if (activeView === "home") {
                            await loadHome();
                        } else if (activeView === "anniversaries") {
                            await loadAnniversaries();
                        }
                    } catch (err) {
                        toast(err.message, "error");
                        submitBtn.disabled = false;
                        submitBtn.textContent = "保存设置";
                    }
                });
            },
        }
    );
}

/* ---------- 路由与启动 ---------- */

window.addEventListener("hashchange", () => {
    if (!appStarted) return;
    showView(currentRoute());
});

async function init() {
    try {
        const status = await apiGet("/api/auth/status");
        if (status.authenticated) {
            hideLogin();
            await enterApp();
            return;
        }
    } catch {
        // 服务异常时先展示登录页
    }
    showLogin();
}

if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
    window.addEventListener("load", () => {
        navigator.serviceWorker.register("/service-worker.js").catch(() => {
            // PWA 注册失败不影响正常使用
        });
    });
}

init();
