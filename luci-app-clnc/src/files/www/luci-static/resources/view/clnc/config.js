'use strict';
'require view';
'require form';
'require fs';
'require ui';

function opt(s, cls, name, title, desc) {
	return (s.option || s.addOption).call(s, cls, name, title, desc);
}

return view.extend({
	load: function () {
		return fs.exec('/usr/libexec/clnc-status.sh').then(function (res) {
			try { return JSON.parse(res.stdout); } catch (e) { return null; }
		}).catch(function () { return null; });
	},

	render: function (status) {
		var m = new form.Map('clnc', 'CLNC免流',
			'全局 TUN 模式下本机与局域网流量自动走免流通道（TCP 走模式通道，UDP/特殊端口经 CNS）；关闭全局则只开 socks5 127.0.0.1:1081 手动使用。');

		var st = m.section(form.NamedSection, 'main', 'clnc', '状态');
		var statusOpt = opt(st, form.DummyValue, '_status', '运行状态');
		statusOpt.cfgvalue = function () {
			if (!status) return '未知（状态脚本无响应）';
			if (!status.running) return '未运行';
			return '运行中 pid ' + status.pid + '，模式 ' + status.mode +
				(status.global === '1' ? '，全局 TUN' : '，socks5-only') +
				'，tunDev ' + (status.tun ? '已建' : '未建') +
				'，引流规则 ' + (status.rules ? '已生效' : '未生效');
		};
		var exitOpt = opt(st, form.DummyValue, '_exit', '出口 IP / 延迟');
		exitOpt.cfgvalue = function () {
			if (!status || !status.exit_ip) return '—（未运行或出口不通）';
			return status.exit_ip + (status.latency_ms ? '，约 ' + status.latency_ms + ' ms' : '');
		};
		var testBtn = opt(st, form.Button, '_test', '连通性测试');
		testBtn.inputtitle = '重新检测出口';
		testBtn.onclick = function () {
			return fs.exec('/usr/libexec/clnc-status.sh').then(function (res) {
				var s = null;
				try { s = JSON.parse(res.stdout); } catch (e) {}
				ui.addNotification(null, E('p',
					s && s.exit_ip
						? '出口 IP ' + s.exit_ip + '，延迟约 ' + s.latency_ms + ' ms，模式 ' + s.mode
						: '出口不通：核心未运行或通道失效'));
			});
		};

		var s = m.section(form.NamedSection, 'main', 'clnc', '设置');
		var mode = opt(s, form.ListValue, 'mode', '免流模式',
			'彩信直连走电信 WAP 网关 10.0.0.200:80、伪造 Host mmsc.vnet.mobi，模组 APN 为 ctnet 时该内网地址一般不通，需把模组 APN 改为 ctwap 才能用（改 APN 会影响整机上网的网速/NAT/公网访问）；百度直连等其他模式不需要改 APN。插件本身不修改 APN。');
		mode.value('baidu', '百度直连（联通）');
		mode.value('caixin', '彩信直连（电信 WAP 网关）');
		mode.value('uc', 'UC动态（联通）');
		mode.value('wangka', '王卡动态（联通）');
		mode.value('dianxin_domain', '电信域名（百度域名）');
		mode.value('dianxin_unicom', '电信联通（百度 IP）');
		var v6 = opt(s, form.ListValue, 'ipv6', 'IPv6');
		v6.value('deny', '禁网（防跳）');
		v6.value('allow', '放行直连');
		var gl = opt(s, form.Flag, 'global', '全局 TUN 模式',
			'开启后本机与局域网流量全部走免流（UDP 经 CNS）；关闭则只开 socks5 1081。');
		gl.rmempty = false;
		gl.default = '1';
		var en = opt(s, form.Flag, 'enable', '启用');
		en.rmempty = false;
		en.default = '0';

		return m.render();
	}
});
