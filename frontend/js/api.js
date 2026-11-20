// 与后端通信的轻量封装

const JSON_HEADERS = { "Content-Type": "application/json" };

async function request(path, options = {}) {
    let res;
    try {
        res = await fetch(path, options);
    } catch {
        throw new Error("连不上小窝啦，检查一下服务有没有启动");
    }
    return handleResponse(res, path);
}

async function handleResponse(res, path) {
    if (res.status === 401 && path !== "/api/auth/login") {
        window.dispatchEvent(new Event("baby-nest:auth-required"));
        throw new Error("登录已过期，请重新输入暗号");
    }

    if (!res.ok) {
        let message = "请求失败了，稍后再试试";
        try {
            const data = await res.json();
            if (typeof data.detail === "string") {
                message = data.detail;
            } else if (Array.isArray(data.detail) && data.detail[0]?.msg) {
                message = data.detail[0].msg;
            }
        } catch {
            // 响应不是 JSON，使用默认文案
        }
        throw new Error(message);
    }

    if (res.status === 204) return null;
    const contentType = res.headers.get("content-type") || "";
    return contentType.includes("application/json") ? res.json() : null;
}

export async function apiGet(path) {
    return request(path, { credentials: "same-origin" });
}

export async function apiSend(path, method, body) {
    return request(path, {
        method,
        headers: JSON_HEADERS,
        credentials: "same-origin",
        body: JSON.stringify(body ?? {}),
    });
}

export async function apiUpload(path, formData) {
    return request(path, {
        method: "POST",
        credentials: "same-origin",
        body: formData,
    });
}

export async function apiDelete(path) {
    return request(path, { method: "DELETE", credentials: "same-origin" });
}
