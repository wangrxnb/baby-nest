# 宝宝小窝 · 阿里云部署操作步骤（无域名版）

本文记录本次实际部署流程，照抄命令即可。

## 本机环境

| 项目 | 内容 |
| --- | --- |
| 服务器 | 阿里云服务器，华北 2（北京） |
| 系统 | Ubuntu 24.04.2 LTS，x86_64，系统盘 40G |
| 公网 IP | `182.92.5.40` |
| SSH 用户 | `admin`（有 sudo 权限，不是 root） |
| 域名 | 暂未购买 |
| 访问方式 | 先用 `http://182.92.5.40` |

> 没有域名时只能先走 HTTP，登录暗号在网络上是明文传输的，请设置一个强一点的暗号。
> 北京地域以后绑定域名需要先完成 ICP 备案。
>
> 2026-11-29 已从旧临时服务器 `123.57.159.22` 迁移到本机；旧服务器的 `baby-nest` 已停止并禁用，数据保留到试用期结束。本文按正式服务器更新。

---

## 0. 开始前确认

- [ ] 阿里云安全组 / 防火墙已放行 `22` 和 `80` 端口
- [ ] 本地项目已打包为 `D:\code\pycharm_space\baby-nest\baby-nest-deploy.tar.gz`
- [ ] 服务器是干净的 Ubuntu 24.04，没有安装宝塔或其他会占用 80 端口的服务

如果包丢了或代码有更新，在本地项目目录重新打包：

```powershell
cd D:\code\pycharm_space\baby-nest
tar -czf baby-nest-deploy.tar.gz `
  --exclude=.venv --exclude=backend/data --exclude=.env `
  --exclude=.idea --exclude=__pycache__ --exclude=.git `
  backend frontend deploy README.md .env.example
```

> **不要**把 `.env`、`backend/data`、`.venv` 打包上传。
> 服务器上的数据在 `/var/lib/baby-nest`，不在代码目录里。
>
> **Windows 打包注意**：`deploy/*.sh` 可能带 CRLF 换行，服务器上运行 `setup.sh` 会报 `set: pipefail: invalid option name`。解压后先执行：
>
> ```bash
> sudo find /opt/baby-nest -type f \( -name "*.sh" -o -name "*.service" -o -name "*.conf" \) -exec sed -i 's/\r$//' {} +
> ```

---

## 1. 上传代码

### 1.1 在本地 Windows PowerShell 里执行

不要在你的服务器终端里执行这一步。

```powershell
cd D:\code\pycharm_space\baby-nest
scp .\baby-nest-deploy.tar.gz admin@182.92.5.40:/tmp/
```

提示输入 `admin` 密码时正常输入（不会显示），密码不要发到聊天或文档里。

### 1.2 回到服务器终端执行

```bash
sudo mkdir -p /opt/baby-nest
sudo tar -xzf /tmp/baby-nest-deploy.tar.gz -C /opt/baby-nest
rm /tmp/baby-nest-deploy.tar.gz
ls /opt/baby-nest
```

应该看到：

```
backend  deploy  frontend  README.md  .env.example
```

---

## 2. 开放 80 端口

在阿里云控制台操作：

- **ECS 云服务器**：实例 → 安全组 → 入方向 → 添加规则
  - 协议：`TCP`
  - 端口：`80/80`
  - 授权对象：`0.0.0.0/0`
- **轻量应用服务器**：防火墙 → 添加规则，TCP `80`，来源 `0.0.0.0/0`

`443` 暂时可以先不开，以后启用 HTTPS 时再加上。

---

## 3. 一键部署

在服务器上执行：

```bash
cd /opt/baby-nest
sudo env PIP_INDEX_URL=https://pypi.tuna.tsinghua.edu.cn/simple bash deploy/setup.sh --no-domain
```

过程中会提示：

```
请设置进小窝的暗号（直接回车自动生成）:
```

- 可以输入自己的暗号（输入时不显示）
- 也可以直接回车，让脚本随机生成
- 脚本结束后如果随机生成了暗号，会打印在最后，请立刻记下来
- **不要把暗号发给我或写进这篇文档**

脚本会自动完成：

1. 安装 Python、Nginx、UFW 等依赖
2. 创建服务用户 `babynest`
3. 创建数据目录 `/var/lib/baby-nest`
4. 创建虚拟环境并安装依赖
5. 生成 `/opt/baby-nest/.env`（暗号、数据目录、签名密钥）
6. 配置 systemd 服务 `baby-nest`
7. 配置 Nginx 反向代理到 `127.0.0.1:8000`
8. 配置防火墙
9. 安装每天 03:30 的自动备份

最后应该看到：

```
宝宝小窝部署完成
访问地址：http://182.92.5.40
数据目录：/var/lib/baby-nest
```

如果访问地址显示「服务器公网IP」，直接使用 `182.92.5.40`。

---

## 4. 验证

```bash
sudo systemctl status baby-nest --no-pager
curl -I http://127.0.0.1:8000/
curl -I http://127.0.0.1/
sudo ufw status
```

期望：

- `baby-nest` 状态为 `active (running)`
- 两个 `curl` 都返回 `HTTP/1.1 200 OK`
- `ufw` 显示 `80/tcp ALLOW`

然后在本机或手机浏览器打开：

```
http://182.92.5.40/
```

看到登录页，输入暗号能进入小窝即部署成功。

---

## 5. 首次进入

1. 输入暗号登录
2. 点右上角 ⚙️ 设置昵称和「在一起的第一天」
3. 先不要急着录入大量数据，如果准备迁移本地记录，等迁移完成后再开始使用

> 如果忘了暗号：登录服务器后执行
>
> ```bash
> sudo nano /opt/baby-nest/.env
> ```
>
> 修改 `APP_PASSWORD`，保存后重启：
>
> ```bash
> sudo systemctl restart baby-nest
> ```
>
> 数据不会受影响。

---

## 6. 从旧临时服务器迁移数据（2026-11-29 已完成）

> 旧服务器 `123.57.159.22` 的 `baby-nest` 已停止并禁用，数据保留到试用期结束。下面是本次实际迁移步骤，留作记录；旧机释放后本节仅作参考。

### 6.1 迁移前确认

- 新服务器已完成部署，`http://182.92.5.40` 能打开；
- 旧服务器还能 SSH 登录，数据在 `/var/lib/baby-nest`；
- 两台服务器在同一地域且内网互通（本次内网 IP：旧 `172.24.7.119`，新 `172.24.8.143`，以实际 `hostname -I` 为准）；
- 迁移期间旧站会停机，先和对方说一声。

### 6.2 停旧站并复制数据

在新服务器生成临时密钥：

```bash
ssh-keygen -q -t ed25519 -N "" -f /tmp/bn-migrate -C bn-migrate
cat /tmp/bn-migrate.pub
```

把输出的公钥追加到旧服务器 `admin` 的 `~/.ssh/authorized_keys`，然后在旧服务器停服务：

```bash
sudo systemctl stop baby-nest
```

回到新服务器，通过内网复制（`--rsync-path="sudo rsync"` 用来读取旧机的 babynest 数据目录）：

```bash
sudo rm -rf /tmp/bn-restore
sudo mkdir -p /tmp/bn-restore
sudo chown admin:admin /tmp/bn-restore

rsync -a --exclude=logs --rsync-path="sudo rsync" \
  -e "ssh -i /tmp/bn-migrate -o StrictHostKeyChecking=accept-new" \
  admin@172.24.7.119:/var/lib/baby-nest/ /tmp/bn-restore/
```

本次 195 张照片、约 740MB，内网约 81MB/s，几秒完成。

### 6.3 校验

```bash
find /tmp/bn-restore/uploads -type f | wc -l   # 应为 195

python3 - <<'PY'
import sqlite3
c = sqlite3.connect("/tmp/bn-restore/baby-nest.db")
print("integrity:", c.execute("pragma integrity_check").fetchone()[0])
for t in ("events", "photos", "anniversaries", "periods", "intimacy"):
    print(t, c.execute(f"select count(*) from {t}").fetchone()[0])
PY
```

本次结果：7 个故事、195 张照片、4 个纪念日、5 条小日子、0 条爱爱记录。

### 6.4 恢复到新服务器

```bash
sudo systemctl stop baby-nest
sudo cp -f /tmp/bn-restore/baby-nest.db /var/lib/baby-nest/baby-nest.db
sudo rsync -a /tmp/bn-restore/uploads/ /var/lib/baby-nest/uploads/
sudo chown -R babynest:babynest /var/lib/baby-nest
sudo systemctl start baby-nest
```

> 数据库和 `uploads/` 必须一起恢复，不能只恢复其中一个。

### 6.5 验证与清理

- 登录网页检查照片、故事、纪念日、小日子；
- 确认无误后清理临时密钥和临时数据：

```bash
# 新服务器
rm -f /tmp/bn-migrate /tmp/bn-migrate.pub
sudo rm -rf /tmp/bn-restore

# 旧服务器：从 ~/.ssh/authorized_keys 删掉 bn-migrate 那一行
```

- 旧服务器保持停止并禁用：

```bash
sudo systemctl stop baby-nest
sudo systemctl disable baby-nest
```

> `.env` 在 `/opt/baby-nest/.env`，不在数据目录里；迁移暗号和登录密钥时要单独复制。本次 `.env` 已原样迁移，暗号和 `SECRET_KEY` 保持不变。

---

## 7. 日常运维

### 7.1 查看状态和日志

```bash
sudo systemctl status baby-nest --no-pager
sudo journalctl -u baby-nest -f
tail -f /var/lib/baby-nest/logs/server.log
```

### 7.2 重启 / 停止 / 启动

```bash
sudo systemctl restart baby-nest
sudo systemctl stop baby-nest
sudo systemctl start baby-nest
```

服务器重启后服务会自动启动，数据在磁盘上，不需要重新部署或同步数据。

### 7.3 数据备份

- 服务器自动备份：每天 03:30，位置 `/var/backups/baby-nest/`，保留 14 天
- 网页一键导出：右上角 ⚙️ →「导出备份」
- 建议定期把导出的 zip 存到网盘或移动硬盘

### 7.4 更新代码

以后优化了功能，重新部署代码即可，**数据不需要同步**：

1. 本地重新打包（见第 0 节）
2. 上传到 `/tmp`
3. 服务器上覆盖解压：

```bash
sudo tar -xzf /tmp/baby-nest-deploy.tar.gz -C /opt/baby-nest
rm /tmp/baby-nest-deploy.tar.gz
# Windows 打的包先转 LF，否则 setup.sh 会报 pipefail 错误
sudo find /opt/baby-nest -type f \( -name "*.sh" -o -name "*.service" -o -name "*.conf" \) -exec sed -i 's/\r$//' {} +
```

4. 安装依赖并重启：

```bash
cd /opt/baby-nest
sudo .venv/bin/pip install -r backend/requirements.txt
sudo systemctl restart baby-nest
```

数据目录 `/var/lib/baby-nest` 完全不受影响，`.env` 也会保留。

更完整的更新与恢复步骤见 [`deploy/README.md`](README.md)。

---

## 8. 以后绑定域名 + HTTPS

北京地域需要先完成 ICP 备案，然后：

1. 域名 DNS 添加 `A` 记录，解析到 `182.92.5.40`
2. 阿里云安全组放行 `443`
3. 在服务器上重新运行：

```bash
cd /opt/baby-nest
sudo bash deploy/setup.sh 你的域名 你的邮箱
```

脚本会保留现有暗号和签名密钥，申请 Let's Encrypt 证书，并自动把 `COOKIE_SECURE` 改成 `1`。

完成后用 `https://你的域名` 访问。原有数据不受影响，但需要重新登录一次。

---

## 9. 常见问题

**浏览器打不开 `http://182.92.5.40`**

按顺序检查：

```bash
sudo systemctl status nginx --no-pager
sudo nginx -t
sudo systemctl status baby-nest --no-pager
sudo ufw status
```

再确认阿里云安全组已放行 `80`。

**页面 502 Bad Gateway**

后端没起来：

```bash
sudo systemctl status baby-nest --no-pager
sudo journalctl -u baby-nest -n 100 --no-pager
```

**忘了登录暗号**

修改 `/opt/baby-nest/.env` 里的 `APP_PASSWORD`，然后：

```bash
sudo systemctl restart baby-nest
```

**照片上传失败**

检查图片是否超过 30MB，以及 Nginx 的 `client_max_body_size`（部署脚本已设为 32m）。

**服务器重启后网站打不开**

先等一两分钟，再执行：

```bash
sudo systemctl status baby-nest --no-pager
```

正常会自动启动，数据不需要恢复。

**更新代码后页面还是旧的**

浏览器按 `Ctrl + F5` 强制刷新。服务端已设置静态文件不缓存。

---

## 10. 常用命令速查

```bash
# 看服务
sudo systemctl status baby-nest --no-pager

# 重启
sudo systemctl restart baby-nest

# 实时日志
sudo journalctl -u baby-nest -f

# 自动备份
sudo /usr/local/bin/baby-nest-backup

# 测试反代
curl -I http://127.0.0.1/

# 看数据目录
sudo ls -la /var/lib/baby-nest
```

---

> 记住三条底线：
>
> 1. 永远不要删除 `/var/lib/baby-nest`
> 2. 恢复数据时数据库和 `uploads/` 必须一起恢复
> 3. 定期把备份下载到本地或网盘
