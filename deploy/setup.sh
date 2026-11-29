#!/usr/bin/env bash
# 宝宝小窝 - Ubuntu/Debian 一键部署脚本
# 用法（在项目根目录、以 root 运行）：
#   sudo bash deploy/setup.sh <域名> <邮箱>
#   sudo bash deploy/setup.sh --no-domain    # 没有域名，先用 http://服务器IP 访问
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
APP_DIR="$(cd -- "$SCRIPT_DIR/.." && pwd)"
DATA_DIR="/var/lib/baby-nest"
SERVICE_USER="babynest"
SERVICE_NAME="baby-nest"

NO_DOMAIN=0
DOMAIN="${1:-}"
EMAIL="${2:-}"
if [[ "$DOMAIN" == "--no-domain" || "$DOMAIN" == "-" ]]; then
    NO_DOMAIN=1
    DOMAIN=""
    EMAIL=""
fi
DOMAIN_ENABLED=0
PASSWORD_IS_NEW=0

log() { printf '\n\033[1;33m[宝宝小窝]\033[0m %s\n' "$*"; }

if [[ $EUID -ne 0 ]]; then
    echo "请用 root 运行：sudo bash deploy/setup.sh <域名> <邮箱>"
    echo "没有域名时：sudo bash deploy/setup.sh --no-domain"
    exit 1
fi

if [[ ! -f "$APP_DIR/backend/main.py" ]]; then
    echo "没有找到 $APP_DIR/backend/main.py，请在项目根目录下运行本脚本。"
    exit 1
fi

if [[ "$APP_DIR" == /root/* || "$APP_DIR" == /home/* ]]; then
    echo "请把项目放到 /opt/baby-nest 等目录后再运行（systemd 的 ProtectHome 会阻止访问 /root 和 /home）。"
    exit 1
fi

if [[ $NO_DOMAIN -eq 0 && -z "$DOMAIN" ]]; then
    read -rp "域名（没有域名直接回车，先用 IP 访问）: " DOMAIN
fi

if [[ $NO_DOMAIN -eq 1 || -z "$DOMAIN" ]]; then
    DOMAIN="_"
    EMAIL=""
else
    DOMAIN_ENABLED=1
    if [[ -z "$EMAIL" ]]; then
        read -rp "Let's Encrypt 证书邮箱: " EMAIL
    fi
    if [[ ! "$DOMAIN" =~ ^[A-Za-z0-9.-]+\.[A-Za-z]{2,}$ ]]; then
        echo "域名格式不正确：$DOMAIN"
        exit 1
    fi
    if [[ -z "$EMAIL" ]]; then
        echo "邮箱不能为空"
        exit 1
    fi
fi

log "1/9 安装系统依赖..."
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y python3 python3-venv python3-pip nginx certbot python3-certbot-nginx ufw curl

log "2/9 设置服务器时区..."
timedatectl set-timezone Asia/Shanghai 2>/dev/null || true

log "3/9 创建服务用户和数据目录..."
if ! id -u "$SERVICE_USER" >/dev/null 2>&1; then
    useradd --system --home "$DATA_DIR" --shell /usr/sbin/nologin "$SERVICE_USER"
fi
mkdir -p "$DATA_DIR" "$DATA_DIR/uploads" "$DATA_DIR/logs"
chown -R "$SERVICE_USER:$SERVICE_USER" "$DATA_DIR"
chmod 750 "$DATA_DIR"

log "4/9 创建虚拟环境并安装 Python 依赖..."
if [[ ! -x "$APP_DIR/.venv/bin/python" ]]; then
    python3 -m venv "$APP_DIR/.venv"
fi
"$APP_DIR/.venv/bin/pip" install --upgrade pip
"$APP_DIR/.venv/bin/pip" install -r "$APP_DIR/backend/requirements.txt"

# 确保服务用户能读取代码和虚拟环境（不递归处理 .env）
chmod o+x "$APP_DIR" 2>/dev/null || true
chmod -R a+rX "$APP_DIR/backend" "$APP_DIR/frontend" "$APP_DIR/.venv" "$APP_DIR/deploy" 2>/dev/null || true

log "5/9 生成生产配置..."
ENV_FILE="$APP_DIR/.env"

read_env_value() {
    "$APP_DIR/.venv/bin/python" - "$ENV_FILE" "$1" <<'PY'
import sys
from pathlib import Path

path = Path(sys.argv[1])
key = sys.argv[2]
if not path.exists():
    raise SystemExit(0)

for raw in path.read_text(encoding="utf-8").splitlines():
    line = raw.strip()
    if not line or line.startswith("#") or "=" not in line:
        continue
    name, value = line.split("=", 1)
    if name.strip() != key:
        continue
    value = value.strip()
    if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
        value = value[1:-1]
    print(value)
    break
PY
}

EXISTING_PASSWORD=""
EXISTING_SECRET=""
if [[ -f "$ENV_FILE" ]]; then
    cp "$ENV_FILE" "$ENV_FILE.bak.$(date +%Y%m%d-%H%M%S)"
    EXISTING_PASSWORD="$(read_env_value APP_PASSWORD)"
    EXISTING_SECRET="$(read_env_value SECRET_KEY)"
fi

APP_PASSWORD="$EXISTING_PASSWORD"
if [[ -z "$APP_PASSWORD" ]]; then
    read -rsp "请设置进小窝的暗号（直接回车自动生成）: " APP_PASSWORD
    echo
    if [[ -z "$APP_PASSWORD" ]]; then
        APP_PASSWORD="$("$APP_DIR/.venv/bin/python" -c 'import secrets; print(secrets.token_urlsafe(15))')"
    fi
    PASSWORD_IS_NEW=1
fi

SECRET_KEY="$EXISTING_SECRET"
if [[ -z "$SECRET_KEY" ]]; then
    SECRET_KEY="$("$APP_DIR/.venv/bin/python" -c 'import secrets; print(secrets.token_hex(32))')"
fi

escape_env_value() {
    printf '%s' "$1" | sed 's/\\/\\\\/g; s/"/\\"/g'
}

{
    printf 'APP_PASSWORD="%s"\n' "$(escape_env_value "$APP_PASSWORD")"
    printf 'SESSION_DAYS=30\n'
    printf 'COOKIE_SECURE=0\n'
    printf 'MAX_UPLOAD_MB=30\n'
    printf 'SECRET_KEY=%s\n' "$SECRET_KEY"
    printf 'BABY_NEST_DATA=%s\n' "$DATA_DIR"
} > "$ENV_FILE"
chown root:"$SERVICE_USER" "$ENV_FILE"
chmod 640 "$ENV_FILE"

log "6/9 配置 systemd 服务..."
sed -e "s|__APP_DIR__|$APP_DIR|g" \
    -e "s|__DATA_DIR__|$DATA_DIR|g" \
    -e "s|__SERVICE_USER__|$SERVICE_USER|g" \
    "$SCRIPT_DIR/baby-nest.service" > "/etc/systemd/system/$SERVICE_NAME.service"

systemctl daemon-reload
systemctl enable "$SERVICE_NAME" >/dev/null
if ! systemctl restart "$SERVICE_NAME"; then
    echo "服务启动失败，日志如下："
    journalctl -u "$SERVICE_NAME" -n 60 --no-pager || true
    exit 1
fi
sleep 2
systemctl --no-pager --lines=8 status "$SERVICE_NAME" || true

log "7/9 配置 Nginx 反向代理..."
sed "s|__DOMAIN__|$DOMAIN|g" "$SCRIPT_DIR/nginx.conf" > "/etc/nginx/sites-available/$SERVICE_NAME"
ln -sf "/etc/nginx/sites-available/$SERVICE_NAME" "/etc/nginx/sites-enabled/$SERVICE_NAME"
rm -f /etc/nginx/sites-enabled/default
nginx -t
systemctl reload nginx

log "8/9 配置防火墙（只放行 SSH / 80 / 443）..."
SSH_PORT="$(awk '{print $4}' <<< "${SSH_CONNECTION:-}")"
if [[ "$SSH_PORT" =~ ^[0-9]+$ ]]; then
    ufw allow "${SSH_PORT}/tcp" >/dev/null 2>&1 || true
else
    ufw allow OpenSSH >/dev/null 2>&1 || true
fi
if ! ufw allow 'Nginx Full' >/dev/null 2>&1; then
    ufw allow 80/tcp >/dev/null 2>&1 || true
    ufw allow 443/tcp >/dev/null 2>&1 || true
fi
ufw --force enable >/dev/null 2>&1 || true

log "9/9 配置 HTTPS..."
HTTPS_OK=0
if [[ $DOMAIN_ENABLED -eq 1 ]]; then
    certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos --email "$EMAIL" --redirect || true

    if grep -q 'ssl_certificate' "/etc/nginx/sites-available/$SERVICE_NAME" 2>/dev/null; then
        sed -i 's/^COOKIE_SECURE=.*/COOKIE_SECURE=1/' "$ENV_FILE"
        systemctl restart "$SERVICE_NAME"
        HTTPS_OK=1
    else
        echo
        echo "HTTPS 申请失败。请检查："
        echo "  1) 域名是否已解析到本机公网 IP；"
        echo "  2) 云厂商安全组是否放行 80/443；"
        echo "  3) 大陆服务器是否已完成 ICP 备案。"
        echo "修复后重新运行本脚本即可。"
    fi
else
    echo "没有提供域名，跳过 HTTPS；先用 http://服务器公网IP 访问。"
    echo "以后有域名了，重新运行 sudo bash deploy/setup.sh 域名 邮箱 即可启用 HTTPS。"
fi

if [[ -f "$SCRIPT_DIR/backup.sh" ]]; then
    log "安装每日自动备份..."
    install -m 755 "$SCRIPT_DIR/backup.sh" /usr/local/bin/baby-nest-backup
    cat > /etc/cron.d/baby-nest-backup <<'EOF'
30 3 * * * root /usr/local/bin/baby-nest-backup >> /var/log/baby-nest-backup.log 2>&1
EOF
    chmod 644 /etc/cron.d/baby-nest-backup
    cat > /etc/logrotate.d/baby-nest-backup <<'EOF'
/var/log/baby-nest-backup.log {
    weekly
    rotate 4
    missingok
    notifempty
}
EOF
    if ! /usr/local/bin/baby-nest-backup; then
        echo "首次备份失败，请稍后手动运行 /usr/local/bin/baby-nest-backup 检查。"
    fi
fi

echo
echo "============================================"
echo " 宝宝小窝部署完成"
echo "============================================"
if [[ $DOMAIN_ENABLED -eq 1 ]]; then
    echo " 访问地址：http://$DOMAIN"
    if [[ "$HTTPS_OK" -eq 1 ]]; then
        echo " 访问地址：https://$DOMAIN"
    fi
else
    PUBLIC_IP="$(curl -fsS --max-time 5 https://api.ipify.org 2>/dev/null || true)"
    if [[ -z "$PUBLIC_IP" ]]; then
        PUBLIC_IP="服务器公网IP"
    fi
    echo " 访问地址：http://$PUBLIC_IP"
    echo " 提示：没有域名，暂用 HTTP 访问；以后绑定域名后可再启用 HTTPS。"
fi
if [[ "$PASSWORD_IS_NEW" -eq 1 ]]; then
    echo " 登录暗号：$APP_PASSWORD"
else
    echo " 登录暗号：沿用原有 .env（可查看 $ENV_FILE）"
fi
echo " 数据目录：$DATA_DIR"
echo " 服务管理：systemctl status|restart|stop $SERVICE_NAME"
echo " 实时日志：journalctl -u $SERVICE_NAME -f"
echo " 日志文件：$DATA_DIR/logs/server.log"
echo " 自动备份：/var/backups/baby-nest/（每天 03:30）"
echo "============================================"
