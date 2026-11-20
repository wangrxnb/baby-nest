# 宝宝小窝 · 轻量云服务器部署指南

这份指南面向 **Ubuntu 22.04 / 24.04** 的轻量应用服务器（腾讯云、阿里云等都可以），
部署完成后会得到：

- 一个可以通过域名访问的 HTTPS 站点；
- systemd 常驻服务（开机自启、崩溃自动重启）；
- 独立的数据目录 `/var/lib/baby-nest`（升级代码不会影响数据库和照片）；
- 每天 03:30 自动备份到 `/var/backups/baby-nest/`。

---

## 0. 准备清单

| 项目 | 建议 |
| --- | --- |
| 服务器 | 2 核 2G，Ubuntu 24.04 LTS，系统盘 40G+，带宽 3M 足够两个人用 |
| 地域 | 大陆访问快但需要 ICP 备案；**香港/新加坡免备案**，部署最快 |
| 域名 | 如 `nest.example.com`，`.com` 约 ¥60–80/年 |
| 端口 | 云厂商安全组放行 `22`、`80`、`443` |
| 本地环境 | Windows 10/11 自带 `ssh`、`scp`、`tar` 命令 |

> 成本参考：轻量服务器促销约 ¥100–300/年，域名约 ¥60/年。
> 不想备案可以选香港地域，域名解析后即可申请 HTTPS 证书。

---

## 1. 买服务器、配置域名

1. 在云厂商控制台创建「轻量应用服务器」，系统选 **Ubuntu 24.04 LTS**。
2. 记录公网 IP；在安全组/防火墙中放行 `22`、`80`、`443`。
3. 域名添加 DNS 解析：
   - `A` 记录：主机记录 `@` → 服务器 IP；
   - `A` 记录：主机记录 `www` → 服务器 IP（可选）。
4. **大陆服务器**需要在云厂商完成 ICP 备案（1–3 周）。备案通过前域名无法正常访问 80/443，可以先用 `http://服务器IP` 临时测试。
5. 香港/境外服务器无需备案，DNS 生效后即可继续。

在本地 PowerShell 验证解析：

```powershell
ping 你的域名
```

---

## 2. 上传项目到服务器

> 只上传代码，**不要上传**本地的 `.venv`、`.env`、`backend/data`。
> 数据迁移放到第 4 步。

在本地项目目录执行（把 `服务器IP` 换成你的 IP）：

```powershell
cd D:\code\pycharm_space\baby-nest

# 打包（自动排除本地虚拟环境、数据、配置）
tar -czf baby-nest-deploy.tar.gz `
  --exclude=.venv --exclude=backend/data --exclude=.env `
  --exclude=.idea --exclude=_testtmp --exclude=_assets --exclude=__pycache__ `
  backend frontend deploy README.md .env.example

ssh root@服务器IP "mkdir -p /opt/baby-nest"
scp baby-nest-deploy.tar.gz root@服务器IP:/tmp/
ssh root@服务器IP "tar -xzf /tmp/baby-nest-deploy.tar.gz -C /opt/baby-nest && rm /tmp/baby-nest-deploy.tar.gz"
```

如果本机没有 `tar` 或想用图形界面，可以用 WinSCP 把 `backend`、`frontend`、`deploy`、`README.md`、`.env.example` 上传到 `/opt/baby-nest`，注意排除 `backend/data` 和 `.venv`。

---

## 3. 一键部署

SSH 登录服务器：

```bash
ssh root@服务器IP
cd /opt/baby-nest
sudo bash deploy/setup.sh 你的域名 你的邮箱
```

脚本会依次：

1. 安装 Python 3、Nginx、Certbot、UFW；
2. 创建系统用户 `babynest` 和数据目录 `/var/lib/baby-nest`；
3. 创建虚拟环境并安装依赖；
4. 生成 `/opt/baby-nest/.env`（提示你设置暗号，直接回车会自动生成随机暗号）；
5. 配置并启动 systemd 服务 `baby-nest`；
6. 配置 Nginx 反向代理（上传限制 12MB，对应后端 10MB）；
7. 放行 SSH / 80 / 443；
8. 申请 Let's Encrypt HTTPS 证书并开启 HTTP→HTTPS 跳转；
9. 安装每日自动备份。

完成后会打印访问地址和登录暗号。

> **pip 下载慢**时可以先设置国内镜像再运行：
>
> ```bash
> sudo PIP_INDEX_URL=https://pypi.tuna.tsinghua.edu.cn/simple \
>   bash deploy/setup.sh 你的域名 你的邮箱
> ```

> **大陆服务器备案还没通过**时，证书申请会失败，站点可先用 `http://服务器IP` 访问。
> 备案通过、域名可以正常解析后，**重新执行一次上面的 setup 命令**即可启用 HTTPS。

---

## 4. 首次使用与迁移本地数据

- 打开 `https://你的域名`，输入脚本显示的暗号；
- 点右上角 ⚙️ 设置昵称和「在一起的第一天」。

如果要把本地已有的记录和照片迁到服务器：

1. **先在本地停止服务**（`Ctrl+C`），保证数据库一致；
2. 在本地 PowerShell 打包并上传：

   ```powershell
   cd D:\code\pycharm_space\baby-nest
   tar -czf baby-nest-data.tar.gz -C backend\data .
   scp baby-nest-data.tar.gz root@服务器IP:/tmp/
   ```

3. 在服务器上停止服务、解压、修正权限、启动：

   ```bash
   sudo systemctl stop baby-nest
   sudo tar -xzf /tmp/baby-nest-data.tar.gz -C /var/lib/baby-nest
   sudo chown -R babynest:babynest /var/lib/baby-nest
   sudo rm /tmp/baby-nest-data.tar.gz
   sudo systemctl start baby-nest
   ```

4. 刷新页面确认纪念日、故事和照片都在。

> 数据包包含 `baby-nest.db`、`uploads/`、`secret.key` 和日志。
> 服务器上的 `.env` 不会被覆盖，登录暗号以服务器 `.env` 为准。

---

## 5. 日常运维

```bash
# 查看状态
sudo systemctl status baby-nest

# 实时日志（终端）
sudo journalctl -u baby-nest -f

# 日志文件（应用自身日志）
tail -f /var/lib/baby-nest/logs/server.log

# 重启 / 停止 / 启动
sudo systemctl restart baby-nest
sudo systemctl stop baby-nest
sudo systemctl start baby-nest
```

### 更新代码

在本地重新打包上传（第 2 步），解压覆盖 `/opt/baby-nest`，然后：

```bash
cd /opt/baby-nest
sudo .venv/bin/pip install -r backend/requirements.txt
sudo systemctl restart baby-nest
```

`.env` 和数据目录都在代码目录之外（或独立文件），更新时不会被覆盖。

### 备份

- 自动备份：每天 **03:30** 运行 `baby-nest-backup`，备份在 `/var/backups/baby-nest/`，保留 14 天；
- 手动备份：

  ```bash
  sudo /usr/local/bin/baby-nest-backup
  ```

- 备份内容：数据库一致性快照 + `uploads/` 照片 + `secret.key`；
- **建议定期把备份下载到本地**（服务器磁盘坏了，同盘备份也会丢）：

  ```powershell
  scp root@服务器IP:/var/backups/baby-nest/*.tar.gz D:\baby-nest-backups\
  ```

### 恢复

```bash
sudo systemctl stop baby-nest
sudo tar -xzf /var/backups/baby-nest/baby-nest-xxxx.tar.gz -C /var/lib/baby-nest
sudo chown -R babynest:babynest /var/lib/baby-nest
sudo systemctl start baby-nest
```

---

## 6. 常见问题

**页面 502 Bad Gateway**
应用没起来。执行 `sudo systemctl status baby-nest` 和 `sudo journalctl -u baby-nest -n 100 --no-pager` 查看原因。

**HTTPS 申请失败**
检查：域名是否已解析到本机 IP、云厂商安全组是否放行 80/443、大陆服务器 ICP 备案是否通过。修复后重新运行 `sudo bash deploy/setup.sh 域名 邮箱`。

**能打开页面但登录不了**
如果还没启用 HTTPS，`.env` 里的 `COOKIE_SECURE` 需要是 `0`；启用 HTTPS 后改成 `1` 并重启。setup 脚本会自动处理这一步。

**上传照片失败**
确认没有超过 10MB，且 Nginx 的 `client_max_body_size`（脚本已设 12m）和云厂商安全组都正常。

**手机无法「添加到主屏幕」**
必须是 HTTPS。iPhone 用 Safari 分享菜单，Android 用 Chrome 菜单。

**数据好像没了**
先检查 `.env` 里的 `BABY_NEST_DATA=/var/lib/baby-nest`，再确认没有误删该目录。可以从 `/var/backups/baby-nest/` 恢复。

**服务器时间不对 / 倒计时不准**
setup 已设置 `Asia/Shanghai` 时区，systemd 里也配置了 `TZ`。可用 `timedatectl` 检查。

---

## 7. 安全清单

- [x] 自定义了登录暗号（setup 会让你设置）
- [x] 使用 HTTPS，`COOKIE_SECURE=1`
- [x] 防火墙只开放 SSH / 80 / 443
- [x] 数据在 `/var/lib/baby-nest`，有每日备份
- [ ] 建议改用 SSH 密钥登录，并在云控制台关闭密码登录
- [ ] 定期执行 `sudo apt update && sudo apt upgrade -y`
- [ ] 定期把备份下载到本地
- [ ] 不要把 `.env`、`backend/data` 提交到公开仓库

---

更多项目说明见根目录 [README.md](../README.md)。
