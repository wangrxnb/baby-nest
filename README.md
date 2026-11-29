# 🏡 宝宝小窝

> 记录我们两个人的纪念日、故事和照片的小小网站。
> 暖橘奶油风 · 支持公网部署 · 两个人一起用。

## ✨ 功能

- 🏠 **首页**：在一起 X 天 X 时 X 分 X 秒实时计时、即将到来的纪念日、最近的故事
- 💝 **纪念日**：增删改查、分类、备注、每年自动循环、下一次倒计时
- ✨ **自动里程碑**：根据「在一起的第一天」自动计算每 100 天、520 / 999 / 1314 / 2013 天和周年纪念，首页与纪念日页都会显示
- 🌙 **农历纪念日**：支持农历生日 / 七夕等，可选择每年循环或只过一次；循环条目每年自动换算成对应公历日期。农历生日可填写出生年份，自动显示现在几岁、已经过了多少个生日、下一次是第几个生日
- 📖 **时光轴**：按时间倒序记录有意义的事件，可配文字、地点和照片；照片多时每条故事预览前 6 张，点「查看详情」打开完整故事和全部照片缩略图
- 🗺️ **旅行地图**：中国地图上点亮去过的省份，点击省份查看/记录旅程趣事并上传照片；编辑故事时可以删除已有照片，也可以继续追加
- 📷 **照片墙**：多图上传、拍立得式展示、点击看大图、删除
- 🌸 **小日子**：记录姨妈开始/结束、身体感受和备注，自动统计平均周期并预测下次经期、易孕期和安全期，日历上用不同颜色标出，点击日期会弹窗显示当天状态和记录
- 💞 **爱爱记录**：一天一条记录，可一次添加多个时间点，每个时间点单独选择措施（无措施 / 避孕套 / 体外排精 / 未射精 / 紧急避孕 / 短效避孕 / 长效避孕 / 其他措施），日历上用小爱心标出
- 💾 **一键备份**：设置里导出「数据库 + 全部照片」zip，压缩包内附恢复说明
- 🔐 **共享暗号登录**：公网部署时保护隐私，登录状态保持 30 天
- 📱 **PWA**：可以安装到手机桌面，像 App 一样打开

## 🛠️ 技术栈

| 层 | 技术 |
| --- | --- |
| 前端 | 原生 HTML5 + CSS3 + JavaScript (ES Modules)，零构建工具 |
| 后端 | Python 3.10+ / FastAPI |
| 数据库 | SQLite（单文件） |
| 农历 | [lunardate](https://pypi.org/project/lunardate/) |
| 缩略图 | [Pillow](https://python-pillow.org/)（480px，按需生成并缓存） |
| 地图 | [Apache ECharts](https://echarts.apache.org/) + 官方中国地图 GeoJSON（均已本地打包） |
| 部署 | Uvicorn + Caddy / Nginx（可选） |

> 地图数据使用 ECharts 官方 `china.json`，已随项目本地打包，不请求外网 CDN。
> 公网发布时请遵守相关地图数据使用规范。

## 📁 目录结构

```
baby-nest/
├── backend/
│   ├── main.py            # FastAPI 入口、API、静态文件托管
│   ├── database.py        # SQLite 连接与建表
│   ├── backup.py          # 一键备份：数据库快照 + 照片打包 zip
│   ├── auth.py            # 共享口令登录、签名 Cookie、失败限流
│   ├── lunar_utils.py     # 农历换算
│   ├── milestones.py      # 100 天 / 周年等自动里程碑计算
│   ├── periods.py         # 小日子：姨妈记录统计与预测
│   ├── intimacy.py        # 小日子：爱爱记录
│   ├── schemas.py         # 请求体模型
│   ├── config.py          # 配置（读 .env / 环境变量）
│   ├── requirements.txt
│   └── data/              # 运行时生成：数据库、照片、密钥
├── frontend/
│   ├── index.html
│   ├── css/style.css
│   ├── js/                # app / home / anniversaries / periods / timeline / map / photos …
│   ├── vendor/            # 本地打包的 ECharts 与中国地图 GeoJSON
│   ├── icons/
│   ├── manifest.json
│   └── service-worker.js
├── deploy/                # 服务器部署脚本与教程
│   ├── setup.sh           # Ubuntu 一键部署
│   ├── nginx.conf         # Nginx 反向代理模板
│   ├── baby-nest.service  # systemd 服务模板
│   ├── backup.sh          # 数据备份脚本
│   └── README.md          # 从买服务器到上线的完整教程
├── .env.example
├── run.bat                # Windows 一键启动
├── dev.bat                # 本地开发（自动重载）
├── run.sh                 # macOS / Linux 一键启动
└── README.md
```

## 🚀 快速开始

### 方式一：一键启动

- **Windows**：双击 `run.bat`
- **macOS / Linux**：

  ```bash
  chmod +x run.sh && ./run.sh
  ```

首次运行会自动创建虚拟环境、安装依赖、生成 `.env`，然后启动服务。

### 方式二：命令行启动（推荐本地开发，实时看日志）

在 PyCharm 底部 **Terminal**（或 Windows Terminal / cmd / PowerShell）里：

```powershell
cd D:\code\pycharm_space\baby-nest

# 普通启动（也可以直接运行 .\run.bat）
.\.venv\Scripts\python.exe -m uvicorn main:app --app-dir backend --host 127.0.0.1 --port 8000 --log-config backend/logging.json

# 开发模式：改了后端代码自动重启（前端静态文件刷新浏览器即可）
.\dev.bat
```

服务跑在前台，日志会实时打印在终端里。

**停止服务**：在该终端按 `Ctrl + C`。如果 cmd 追问「终止批处理操作吗(Y/N)?」，输入 `Y` 回车即可。
如果窗口关了但端口还被占用，可以这样查杀：

```bat
netstat -ano | findstr :8000
taskkill /PID <上面查到的PID> /F
```

### 方式三：手动启动

```bash
# 1. 创建虚拟环境
python -m venv .venv

# 2. 激活（Windows）
.venv\Scripts\activate
# 激活（macOS / Linux）
source .venv/bin/activate

# 3. 安装依赖
pip install -r backend/requirements.txt

# 4. 准备配置
cp .env.example .env
#    打开 .env，把 APP_PASSWORD 改成只有你们俩知道的暗号

# 5. 启动（日志会同时写入 backend/data/logs/server.log）
uvicorn main:app --app-dir backend --host 0.0.0.0 --port 8000 --log-config backend/logging.json
```

浏览器打开 **http://localhost:8000**，默认暗号是 `baby520`（**请务必修改**）。

第一次进入后，点右上角 ⚙️ 设置你们的昵称和「在一起的第一天」，首页计时就会动起来。

## ⚙️ 配置项（`.env`）

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `APP_PASSWORD` | `baby520` | 进小窝的共享暗号，公网部署必须改 |
| `SESSION_DAYS` | `30` | 登录保持天数 |
| `COOKIE_SECURE` | `0` | HTTPS 部署时设为 `1` |
| `MAX_UPLOAD_MB` | `30` | 单张图片大小上限 |
| `SECRET_KEY` | 自动生成 | 登录签名密钥；不填会保存到 `backend/data/secret.key` |
| `BABY_NEST_DATA` | `backend/data` | 数据目录（数据库、照片、密钥） |

## 🌐 部署到公网（两个人随时访问）

推荐使用 **轻量云服务器 + 域名**。仓库内已提供一键部署脚本和完整中文教程：

**👉 [deploy/README.md](deploy/README.md)**（完整部署教程）
**👉 [deploy/DEPLOY-STEPS.md](deploy/DEPLOY-STEPS.md)**（阿里云 Ubuntu + 无域名的逐步操作清单）

最简单的流程（Ubuntu 22.04 / 24.04，项目位于 `/opt/baby-nest`）：

```bash
sudo bash deploy/setup.sh 你的域名 你的邮箱
```

脚本会自动完成：安装 Python / Nginx / Certbot → 创建 systemd 服务 → 配置 HTTPS → 使用独立数据目录 `/var/lib/baby-nest` → 安装每日自动备份。

> - 大陆服务器需要域名 ICP 备案；香港/境外服务器免备案。
> - 数据目录在代码目录之外，更新代码不会影响数据库和照片。
> - 服务器时区会设为 `Asia/Shanghai`。

## 💾 数据与备份

所有数据默认都在 `backend/data/`（如果设置了 `BABY_NEST_DATA`，则全部位于该目录下）：

- `baby-nest.db` —— SQLite 数据库（纪念日、故事、照片记录、姨妈记录、爱爱记录及关联关系）
- `uploads/` —— 上传的照片原文件
- `thumbs/` —— 480px 缩略图缓存（可删除，会自动重新生成；备份不需要包含）
- `secret.key` —— 登录签名密钥
- `logs/server.log` —— 服务日志（自动轮转，最多保留 3 份历史）

生产部署时，`deploy/setup.sh` 会安装每天 03:30 的自动备份到 `/var/backups/baby-nest/`，默认保留 14 天。

**一键导出备份**：点右上角 ⚙️ →「导出备份」，会下载一个 zip（`baby-nest-backup-日期-时间.zip`），里面有数据库、全部照片和一份恢复说明。文件会保存到**浏览器的默认下载文件夹**（通常是 `C:\Users\用户名\Downloads`），服务器上的临时文件在下载完成后会自动删除。建议定期导出，存到网盘或移动硬盘。导出不包含登录密钥 `secret.key`，恢复后重新输入暗号即可。

手动备份也可以直接把整个 `backend/data/` 文件夹复制走，恢复时放回原位、重启服务。

### 更新代码（升级功能）

代码和数据是分开的：代码在 `/opt/baby-nest`，数据库和照片在 `/var/lib/baby-nest`（由 `.env` 里的 `BABY_NEST_DATA` 指定）。**升级代码不需要迁移或同步数据**，覆盖代码后重启服务，原有记录和照片会自动接上。

简要流程：本地重新打包代码（排除 `.venv`、`.env`、`backend/data`）→ 上传解压到 `/opt/baby-nest` → 服务器执行 `pip install -r backend/requirements.txt`（依赖没变可跳过）→ `sudo systemctl restart baby-nest`。

普通重启服务器也不会丢数据：数据在磁盘上，systemd 服务会开机自启，不需要做任何同步。只有换服务器、重装系统或数据被误删时，才需要用备份恢复。

完整的打包、上传、重启和恢复步骤见 **[deploy/README.md](deploy/README.md)** 的「更新代码」与「恢复」两节。升级前建议先做一次备份。

## 📡 API 一览

除登录相关接口外，其余都需要登录 Cookie。

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/api/auth/login` | 输入暗号登录 |
| POST | `/api/auth/logout` | 退出登录 |
| GET | `/api/auth/status` | 登录状态 |
| GET / PUT | `/api/settings` | 昵称、在一起开始日期 |
| GET / POST | `/api/anniversaries` | 纪念日列表 / 新增 |
| PUT / DELETE | `/api/anniversaries/{id}` | 修改 / 删除 |
| GET | `/api/milestones` | 自动里程碑（100 天、特殊数字、周年） |
| GET / POST | `/api/periods` | 小日子记录列表 / 新增 |
| PUT / DELETE | `/api/periods/{id}` | 修改 / 删除姨妈记录 |
| GET / POST | `/api/intimacy` | 爱爱记录列表 / 新增 |
| PUT / DELETE | `/api/intimacy/{id}` | 修改 / 删除爱爱记录 |
| GET / POST | `/api/events` | 故事列表（可加 `?province=山东` 过滤）/ 新增 |
| PUT / DELETE | `/api/events/{id}` | 修改 / 删除 |
| GET | `/api/travel-map` | 旅行地图：各省份故事数量与封面 |
| GET / POST | `/api/photos` | 照片列表 / 上传 |
| DELETE | `/api/photos/{id}` | 删除照片 |
| GET | `/api/photos/file/{filename}` | 读取照片（需登录） |
| GET | `/api/summary` | 首页汇总数据 |
| GET | `/api/backup/export` | 导出备份 zip（数据库 + 照片 + 恢复说明） |

启动后也可以访问 `http://localhost:8000/docs` 查看自动生成的接口文档。

## ❓ 常见问题

**农历日期提示不存在？**
农历有大月 30 天、小月 29 天，个别月份没有三十；闰月也不是每个月都有。换一个日期试试。如果填了农历年份，也要确认那一年的这个月有没有三十、有没有这个闰月。

**农历生日怎么显示年龄？**
在农历日期下面填写「农历年份」（出生年份），并把分类选成「生日」。卡片上会显示现在几岁、已经过了多少个生日，以及下一次是第几个生日。年份可以留空，留空时只显示倒数，不显示年龄。

**小日子的安全期准吗？**
易孕期和安全期只是根据平均周期推算的参考值（排卵日约为下次经期前 14 天），**不能作为可靠避孕依据**。周期不规律、压力、作息变化都会影响排卵，有避孕需求请咨询医生或使用可靠措施。

**照片上传失败？**
检查格式（jpg / png / gif / webp）和大小（默认 30MB），部署时还要检查反向代理的请求体大小限制。

**一次能上传多少张照片？**
后端没有数量上限，照片会逐张上传。但手机浏览器一次选太多高清照片（尤其 70 张以上）可能因内存不足卡住、刷新页面，或上传时间太长被锁屏打断。建议每次选 20～30 张分批上传，并让页面保持在前台。

**照片多的时候，时光轴/详情弹窗会卡吗？**
不会一次性加载所有原图。列表和详情弹窗用的是 480px 缩略图，并且只加载屏幕附近的照片；点开某张才加载原图。旧照片第一次被查看时会自动生成缩略图，可能稍慢一点，之后就会走缓存。

**忘了暗号怎么办？**
修改 `.env` 里的 `APP_PASSWORD` 后重启服务即可，已有数据不受影响。

**双击 `run.bat` 后看不到日志 / 窗口一闪而过？**
`run.bat` 现在会在服务退出后停在「按任意键关闭窗口」，不会一闪而过；日志也会完整写入 `backend/data/logs/server.log`。
想一边操作一边看实时日志，推荐在 **PyCharm 底部的 Terminal** 里运行 `run.bat`（或直接执行 README 里的 uvicorn 命令），这样窗口不会被误关。

**想换端口？**
启动命令里改 `--port`，或反向代理到对应端口。

## 🗺️ 以后可以加

- 纪念日提前提醒（邮件 / 微信推送）
- 照片按事件分组的时间相册
- 数据导出为 PDF / 电子相册
- 多用户、多小窝

---

> 愿这个小窝，装得下你们所有的纪念日和碎碎念。🏡❤️
