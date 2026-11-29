# 宝宝小窝 · 阿里云部署操作步骤（无域名版）

本文记录本次实际部署流程，照抄命令即可。

## 本机环境

| 项目 | 内容 |
| --- | --- |
| 服务器 | 阿里云 ECS，华北 2（北京） |
| 系统 | Ubuntu 24.04.2 LTS，x86_64，系统盘 30G |
| 公网 IP | `123.57.159.22` |
| SSH 用户 | `admin`（有 sudo 权限，不是 root） |
| 域名 | 暂未购买 |
| 访问方式 | 先用 `http://123.57.159.22` |

> 没有域名时只能先走 HTTP，登录暗号在网络上是明文传输的，请设置一个强一点的暗号。
> 北京地域以后绑定域名需要先完成 ICP 备案。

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

---

## 1. 上传代码

### 1.1 在本地 Windows PowerShell 里执行

不要在你的服务器终端里执行这一步。

```powershell
cd D:\code\pycharm_space\baby-nest
scp .\baby-nest-deploy.tar.gz admin@123.57.159.22:/tmp/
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
访问地址：http://123.57.159.22
数据目录：/var/lib/baby-nest
```

如果访问地址显示「服务器公网IP」，直接使用 `123.57.159.22`。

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
http://123.57.159.22/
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

## 6. 迁移本地数据（可选）

如果要把本机的纪念日、故事、照片、小日子记录迁到服务器，先**不要在服务器网页里录入新内容**，按下面步骤操作。

### 6.1 在本地导出一份备份

打开本机的小窝 → 右上角 ⚙️ →「导出备份」，下载：

```
C:\Users\11072\Downloads\baby-nest-backup-日期-时间.zip
```

### 6.2 上传到服务器

在本地 PowerShell：

```powershell
scp "C:\Users\11072\Downloads\baby-nest-backup-20261120-203023.zip" admin@123.57.159.22:/tmp/
```

把文件名换成你实际下载的文件名。

### 6.3 在服务器上恢复

```bash
# 1. 停服务，保证数据库不再写入
sudo systemctl stop baby-nest

# 2. 先备份服务器当前数据（空库也建议做）
sudo tar -czf /tmp/before-restore-$(date +%Y%m%d-%H%M%S).tar.gz \
  -C /var/lib/baby-nest baby-nest.db uploads

# 3. 解压上传的备份
sudo rm -rf /tmp/bn-restore && sudo mkdir -p /tmp/bn-restore
sudo python3 -m zipfile -e /tmp/baby-nest-backup-20261120-203023.zip /tmp/bn-restore

# 4. 覆盖数据库和照片（两者必须一起恢复）
sudo cp -f /tmp/bn-restore/baby-nest.db /var/lib/baby-nest/baby-nest.db
sudo cp -rf /tmp/bn-restore/uploads/. /var/lib/baby-nest/uploads/

# 5. 修正权限
sudo chown -R babynest:babynest /var/lib/baby-nest

# 6. 启动服务
sudo systemctl start baby-nest
```

然后刷新网页，用服务器的暗号登录，检查纪念日、故事、照片是否都在。

> 备份 zip 不包含登录密钥，恢复后重新登录即可，数据不受影响。
> 不要只恢复数据库或只恢复 `uploads/`，必须成对恢复。

### 6.4 验证

```bash
sudo systemctl status baby-nest --no-pager
sudo tail -n 30 /var/lib/baby-nest/logs/server.log
```

网页里检查照片墙和旅行地图的图片是否正常显示。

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

1. 域名 DNS 添加 `A` 记录，解析到 `123.57.159.22`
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

**浏览器打不开 `http://123.57.159.22`**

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

检查图片是否超过 10MB，以及 Nginx 的 `client_max_body_size`（部署脚本已设为 12MB）。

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
