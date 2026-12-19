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
