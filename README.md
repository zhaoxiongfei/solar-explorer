# 太阳系漫游

双击「太阳系漫游.html」即可离线使用。请用支持 WebGL 2 的现代浏览器打开。页面从土星近景开始，默认以设备时钟的真实速度运行，底栏显示 UTC 时间。

## 怎样观察

- 点底部缩略图飞往天体，点球体或「天体详情」查看介绍、速度和距离。拖动旋转，滚轮或双指捏合缩放。
- 点「太阳系全景」看轨道分布。内行星集中在中心，可滚轮放大。远处彩点、文字和底栏缩略图用来定位，不代表实体大小。
- 点「自由漫游」后拖动转向，W/S 前后，A/D 横移，Q/E 下降上升，按住 Shift 加速。移动速度依据最近天体的距离调整。右侧取景框重置视角。
- 点击时钟设置 1990 至 2060 年的 UTC 时间。空格暂停，倍率菜单可以倒放或加速，回转箭头恢复实时。

## 数据和精度

- [JPL DE440s](https://ssd.jpl.nasa.gov/planets/eph_export.html) 提供日心几何位置和速度。保留双精度切比雪夫系数，浏览器对位置多项式求导得到速度。太阳位于坐标原点，统一以千米计量。地球和月球分别从地月质心还原。火星和四颗巨行星取各系统质心，未加入卫星引起的行星中心摆动。
- 采用 J2000 赤道参考系。时间从系统 UTC 转换到近似 TDB，闰秒表更新至 2017 年 1 月，未来闰秒需按公告增补。地球姿态将 UT1 近似为 UTC。此演示未加入观测光行时、像差或相对论光线弯曲，不适合导航。
- 轨道线取一个恒星公转周期内的 721 个采样点。月球轨迹相对地球显示。轨道线按模拟时间分段刷新，天体本身每帧从星历独立求值。
- 尺寸参考 [JPL 物理参数](https://ssd.jpl.nasa.gov/planets/phys_par.html)，巨行星采用扁球模型。自转使用 [Astronomy Engine](https://github.com/cosinekitty/astronomy) 的 IAU 参考姿态和恒星时。海王星按照该模型的本初子午线速率 541.1397757 度/日显示参考周期。太阳和巨行星采用统一参考自转，未模拟各纬度的差异。地球和月球相互遮光采用视圆盘交叠近似。
- [Solar System Scope](https://www.solarsystemscope.com/textures/) 的纹理按 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 使用，缩放后加入材质和光照。云层、表面经度配准、光晕、环带细节和背景星空均为视觉近似。详见 [素材与依赖许可](public/NOTICE.txt)。

## 开发

静态服务器部署时，将 `dist` 里的站点文件按原有目录结构上传到任意层级，例如 `/demo/solar/` 或 `/site/apps/solar/`。可访问目录地址（以 `/` 结尾）或该目录的 `index.html`。本地双击请使用项目根目录的「太阳系漫游.html」。

使用 Node.js 22.12+ 或 24。首次运行执行 `npm ci`，再用 `npm run dev` 启动本机服务。执行 `npm run build` 输出静态站点到 dist，或用 `npm run portable` 同时生成离线单文件版。

`npm test` 校验位置、速度、自转、时间转换、月球朝向和星历边界。已安装 Chrome 的 macOS 机器可以执行 `node scripts/check.mjs test` 测试离线交互，或执行 `node scripts/check.mjs all` 在 /tmp 下保存不同视口截图。

项目已经包含所需星历。需要重新提取时，从 [NASA NAIF](https://naif.jpl.nasa.gov/pub/naif/generic_kernels/spk/planets/de440s.bsp) 获取原始文件，然后执行 `node scripts/extract.mjs /path/to/de440s.bsp`。

## 地球近地轨道图层

进入地球特写，镜头距地心小于 32 个赤道半径时，页面才请求相对路径下的 `leo.bin`，随后启动独立的 SGP4 Web Worker。其他天体和全景不请求卫星目录或轨道脚本。离开近景、关闭图层或页面转入后台会终止线程，释放三维对象和已解压目录。当前会话保留压缩快照，返回时复用。离线 HTML 自带压缩快照和线程脚本，进入地球近景时才解码执行。

- 点击地球信息旁的「卫星」打开目录。默认显示在役卫星，可筛选空间站、星链、中国卫星、失效卫星、火箭体和碎片。星链与中国卫星等分类会与在役卫星重叠。显示数量为当前筛选的目录记录数。
- 搜索名称、国际编号或 NORAD 编号。选择列表中的目标开始跟随，也可以点击可见光点。拖动可中止跟随。地面轨迹显示在地球表面，轨道线由底栏「轨道」开关控制。
- 目录筛选远地点不超过 2,000 km、近地点非负的目标，剔除状态目录已确认再入的记录。包含无法确认状态的目标。轨道来源为 [satellitedata.dev 的 GP 数据集](https://api.satellitedata.dev/v1/gp-current)，身份信息采用 [CelesTrak SATCAT](https://celestrak.org/satcat/) 的[镜像](https://github.com/astrion-tech/celestrak-mirror)。Orbital data from Space-Track.org, provided by USSPACECOM (18th Space Defense Squadron).
- 用 satellite.js 将 OMM 平均轨道根数按模拟时刻传播至 TEME，经 GMST 转地固系，按地球姿态转入场景。点大小只用于辨认。卫星变轨和大气阻力会影响精度。模拟时间远离快照或单个历元超过 14 天时隐藏相应目标，可切换到快照时间。不可用于导航或避碰。
- 快照超过 24 小时后，仅在地球近景下尝试在线更新，每次尝试间隔至少 6 小时。可用时通过浏览器 Cache Storage 存储新版。归属目录请求失败时沿用已有资料。网络不可用时保留本地快照。
- 开发时可执行 `npm run satellites` 更新打包数据，再执行 `npm run portable`。运行 `node scripts/check-leo.mjs` 检查单文件版，或附加页面 URL 测试网页。运行 `node scripts/check-paths.mjs` 验证子目录部署。
