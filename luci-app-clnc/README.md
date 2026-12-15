# luci-app-clnc 2.0.10

CLNC免流 OpenWrt 插件 v2，结合 li 提供的免流模块合集（10 个模块）重写。
核心为官方 mmmdbybyd/CLNC v1.2 linux_arm64 静态二进制
(https://github.com/mmmdbybyd/CLNC/releases/tag/v1.2, md5 2686fe0b87b384d8f262eaa2dc03fa6b)。
合集里的二进制不使用（tiny/clnc 安卓版全是 32 位 ARM，MU300 内核无
CONFIG_COMPAT 跑不了），只引用改写其配置文本。

2.0.10 修复：停用时清理 nft 引流规则（此前 procd reload 到禁用
不走 stop_service，残留 fwmark 规则把局域网流量送进空路由表，
WiFi 客户端没网）；全局 TUN 下局域网转发被 fw4 防火墙丢弃（tunDev 不在任何 zone、forward 链 policy drop，此前只有设备本身能走免流、WiFi 客户端没网），rules 守护现在往 fw4 插入LAN<->tunDev 放行 + masquerade，停用时一并清理；LuCI 的启用/全局 TUN 选项取消勾选时写 0
而不是删除选项（此前 global 选项被删后默认 1，全局模式关不掉）。

## 模式（LuCI 服务 -> CLNC免流 切换）
- 百度直连（联通）：clnc v6.11 包联通百度配置，TCP 走百度云加速 CONNECT
- 彩信直连（电信）：WAP 网关 10.0.0.200:80 + 伪造 Host mmsc.vnet.mobi
- UC动态（联通）：百度直连彩色CNS 合集 clnc_UC动态(联通)，UC 浏览器代理
- 王卡动态（联通）：同合集 clnc_王卡动态(联通)，QQ浏览器代理 + Q-GUID/Q-TOKEN
- 电信域名：同合集 clnc_电信域名，目标 cloudnproxy.n.shifen.com:443
- 电信联通：同合集 clnc_电信联通，百度 IP CONNECT

注意 APN：彩信直连走电信 WAP 网关 10.0.0.200:80、伪造 Host
mmsc.vnet.mobi，模组 APN 为 ctnet 时该内网地址一般不通，需把
模组 APN 改为 ctwap 才能用此模式；改 APN 会影响整机上网
（网速/NAT/公网访问），慎改。百度直连（联通）等其他模式不需
要改 APN，正常 APN 即可。插件本身不修改 APN。

## 百度 IP
首页只选免流模式；IP/CNS 等在「配置编辑」页直接改配置文件（占位符可切换为真实值查看，推荐 IP 以文本列在该页）。

## 引流
- 全局 TUN（默认）：procd 双 instance，core 建 tunDev，rules 守护等
  tunDev 出现后装 nft mangle 标记（fwmark 999 -> table 101 -> tunDev），
  本机+局域网流量全走免流，UDP/特殊端口经 CNS。clnc 自身 gid 3004
  放行，lo/局域网/私有/Tailscale 放行。IPv6 可禁网防跳或放行。
  （1.1.0 的 bug：setup_rules 写在 start_service 里等 tunDev，但 procd
  要等 start_service 返回才启动 core，必然超时——v2 已修。）
- socks5-only：关全局，只开 socks5 1081 / TCP 6650 / DNS 6653 手动用。
  注意 UDP 经 socks5 associate 会让核心 buffer overflow 崩溃（老二进制
  bug，procd 自动拉起）；UDP 请用全局 TUN。
- LuCI 状态区：运行状态/模式/tunDev/规则/出口 IP/延迟 + 连通性测试按钮
  （借鉴合集 panel 的状态与测速，rpcd acl 只放行 status 脚本 exec）。

## CNS
默认 47.92.236.62:50001/0000 是合集自带公共 CNS（别人架的服务器，
UDP 流量经它，介意换自建 mmmdbybyd/CNS）。UC/王卡模式的 UDP 同样经它。

## 未纳入及理由
- tiny 模式（tiny_v2ray / tiny 多IP版的 tiny 核心）：32 位 ARM 二进制，
  内核无 CONFIG_COMPAT，跑不了；
- sing-box 分流（CLNC_v70 / atp-baidu）：sing-box 二进制 86MB 太大，
  且与本插件定位重叠；其模式切换/面板思路已借鉴到 LuCI 状态区。
- v2ray/xray 链式（clnc+v2ray / v2ray-1.4.2）：arm64 能跑，但链式节点
  需要用户自己的机场节点配置，合集里是示例节点；OP 上已有 clashoo
  生态时用 socks5 1081 链式即可，不内置 xray 避免体积和维护面。
- CLNC面板增强 applabels（按应用分流）：安卓包名体系，OP 路由器无对应概念。

## 安装与测试
apk add --allow-untrusted luci-app-clnc-2.0.1-r4.apk
uci set clnc.main.enable=1; uci commit clnc; /etc/init.d/clnc restart
curl https://ip.sb            # 全局模式出口应为百度代理段
nslookup ip.sb 8.8.8.8        # UDP DNS 经 CNS
# 是否真免流计费以运营商流量查询为准，插件只负责通道
