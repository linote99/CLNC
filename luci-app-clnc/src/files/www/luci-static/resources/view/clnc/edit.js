'use strict';
'require view';
'require fs';
'require ui';
'require uci';

var MODES = [
	['baidu', '百度直连'],
	['caixin', '彩信直连'],
	['uc', 'UC动态（联通）'],
	['wangka', '王卡动态（联通）'],
	['dianxin_domain', '电信域名'],
	['dianxin_unicom', '电信联通']
];

var RECOMMENDED_IPS = [
	'【改配置改哪里】',
	'上方编辑器就是当前模式的配置文件全文，改完点「保存并重启服务」。',
	'文件里的占位符启动时会被替换成默认值；要改值，直接把占位符换成写死的内容：',
	'',
	'百度直连 / 电信联通：',
	'  __BAIDU_IP__     百度代理 IP，换成下方参考 IP 之一',
	'  __CNS_SERVER__   CNS 服务器，格式 IP:端口',
	'  __CNS_PASSWD__   CNS 密码',
	'  __HUNXIAO__      CNS 混淆域名（dm.toutiao.com / gw.alicdn.com 等）',
	'',
	'彩信直连：',
	'  目标地址 10.0.0.200:80（电信 WAP 网关）、伪造 Host mmsc.vnet.mobi 在配置里直接改',
	'  注意 APN：模组 APN 为 ctnet 时 10.0.0.200 一般不通，需把模组 APN 改为 ctwap',
	'  才能用此模式；改 APN 会影响整机上网（网速/NAT/公网访问）。其他模式不用改 APN，',
	'  插件本身不修改 APN。',
	'  __CNS_SERVER__ / __CNS_PASSWD__ / __HUNXIAO__ 同上',
	'',
	'UC动态（联通）：',
	'  __UC_SERVER__    UC 代理服务器，格式 IP:端口',
	'  __UC_AUTH__      Proxy-Authorization 授权串',
	'  __CNS_SERVER__ / __CNS_PASSWD__ / __HUNXIAO__ 同上',
	'',
	'王卡动态（联通）：',
	'  __WANGKA_IP__    QQ浏览器代理 IP',
	'  __ML_HOST__      王卡免流 Host',
	'  __CNS_SERVER__ / __CNS_PASSWD__ / __HUNXIAO__ 同上',
	'',
	'电信域名：',
	'  __DEST_HOST__    百度目标域名',
	'  __CNS_SERVER__ / __CNS_PASSWD__ / __HUNXIAO__ 同上',
	'',
	'其他：socks5 端口 1081、TCP 端口 6650、DNS 端口 6653、Tun 块都在配置里，',
	'改端口注意别和系统其他服务冲突；关闭全局 TUN 时插件会自动去掉 Tun 块。',
	'',
	'【百度直连 IP 参考】（替换 __BAIDU_IP__，按地区×运营商选）',
	'',
	'联通：',
	'  苏州 157.0.146.158 / 157.0.148.53',
	'  南京 153.3.237.117 / 153.3.236.22',
	'  河北保定 110.242.70.68 / 江苏河北 110.242.70.69',
	'  广州 163.177.17.6 / 163.177.17.189 / 157.255.78.51',
	'',
	'电信：',
	'  北京 220.181.7.1 / 220.181.33.174 / 220.181.111.189',
	'  南京 180.101.50.208 / 180.101.50.249 / 180.97.104.168',
	'  苏州 180.97.93.202',
	'  广州 14.215.182.75 / 14.215.179.244',
	'',
	'移动：',
	'  南京 36.155.169.188 / 36.152.45.98 / 36.152.45.97',
	'  北京 39.156.69.161 / 39.156.69.198',
	'  广州 183.240.98.84 / 183.232.233.5',
	'',
	'IP 来源：tiny 百度直连多IP版合集。是否存活/免流以实测为准。'
].join('\n');

function confPath(mode) { return '/etc/clnc/' + mode + '.conf'; }

return view.extend({
	render: function () {
		var modeSel = E('select', { 'class': 'cbi-input-select' },
			MODES.map(function (m) { return E('option', { value: m[0] }, m[1]); }));
		var editor = E('textarea', {
			'class': 'cbi-input-textarea', rows: 28, wrap: 'off',
			style: 'width:100%;font-family:monospace;font-size:12px'
		});
		var fileInput = E('input', { type: 'file', accept: '.conf,.txt', style: 'display:none' });

		var PLACEHOLDERS = {
			__BAIDU_IP__: 'baidu_ip', __CNS_SERVER__: 'cns_server',
			__CNS_PASSWD__: 'cns_passwd', __HUNXIAO__: 'hunxiao',
			__UC_SERVER__: 'uc_server', __UC_AUTH__: 'uc_auth',
			__WANGKA_IP__: 'wangka_ip', __ML_HOST__: 'ml_host',
			__DEST_HOST__: 'dest_host'
		};
		var showReal = false;
		var uciVals = {};
		uci.load('clnc').then(function () {
			Object.keys(PLACEHOLDERS).forEach(function (ph) {
				uciVals[ph] = uci.get('clnc', 'main', PLACEHOLDERS[ph]) || '';
			});
		});
		function toReal(txt) {
			Object.keys(PLACEHOLDERS).forEach(function (ph) {
				if (uciVals[ph]) txt = txt.split(ph).join(uciVals[ph]);
			});
			return txt;
		}
		function toPlaceholder(txt) {
			Object.keys(PLACEHOLDERS)
				.filter(function (ph) { return uciVals[ph]; })
				.sort(function (a, b) { return uciVals[b].length - uciVals[a].length; })
				.forEach(function (ph) { txt = txt.split(uciVals[ph]).join(ph); });
			return txt;
		}

		function load() {
			return fs.read(confPath(modeSel.value)).then(function (txt) {
				editor.value = showReal ? toReal(txt) : txt;
			}).catch(function (e) {
				ui.addNotification(null, E('p', '读取失败：' + e.message));
			});
		}

		modeSel.addEventListener('change', load);

		var toggleBtn = E('button', { 'class': 'cbi-button', style: 'margin-right:8px' }, '切换到真实配置');
		toggleBtn.addEventListener('click', function () {
			showReal = !showReal;
			editor.value = showReal ? toReal(editor.value) : toPlaceholder(editor.value);
			toggleBtn.textContent = showReal ? '切换到占位符配置' : '切换到真实配置';
		});

		var saveBtn = E('button', { 'class': 'cbi-button cbi-button-apply', style: 'margin-right:8px' }, '保存并重启服务');
		saveBtn.addEventListener('click', function () {
			fs.write(confPath(modeSel.value), editor.value).then(function () {
				return fs.exec('/etc/init.d/clnc', ['restart']);
			}).then(function () {
				ui.addNotification(null, E('p', '已保存并重启 CLNC 服务。'));
			}).catch(function (e) {
				ui.addNotification(null, E('p', '保存失败：' + e.message));
			});
		});

		var dlBtn = E('button', { 'class': 'cbi-button', style: 'margin-right:8px' }, '下载配置');
		dlBtn.addEventListener('click', function () {
			var blob = new Blob([editor.value], { type: 'text/plain' });
			var a = E('a', {
				href: URL.createObjectURL(blob),
				download: modeSel.value + '.conf'
			});
			document.body.appendChild(a);
			a.click();
			a.remove();
		});

		var upBtn = E('button', { 'class': 'cbi-button', style: 'margin-right:8px' }, '上传配置');
		upBtn.addEventListener('click', function () { fileInput.click(); });
		fileInput.addEventListener('change', function () {
			var f = fileInput.files[0];
			if (!f) return;
			f.text().then(function (txt) {
				editor.value = showReal ? toReal(txt) : txt;
				ui.addNotification(null, E('p', '已载入 ' + f.name + '，确认无误后点保存。'));
			});
			fileInput.value = '';
		});

		load();

		return E('div', { 'class': 'cbi-map' }, [
			E('h2', 'CLNC免流配置编辑'),
			E('div', { 'class': 'cbi-map-descr' },
				'直接编辑各模式的配置文件（/etc/clnc/*.conf）。占位符 __BAIDU_IP__、__CNS_SERVER__、__CNS_PASSWD__ 等由设置页的 UCI 值在启动时替换，占位符的值来自 UCI 默认配置，如需改 IP/CNS 直接把占位符换成写死的值。改坏了可重新安装插件恢复默认配置。'),
			E('div', { 'class': 'cbi-section' }, [
				E('div', { 'class': 'cbi-value' }, [
					E('label', { 'class': 'cbi-value-title' }, '免流模式'),
					E('div', { 'class': 'cbi-value-field' }, [modeSel])
				]),
				E('div', { 'class': 'cbi-value' }, [
					E('div', { 'class': 'cbi-value-field' }, [editor])
				]),
				E('div', { 'class': 'cbi-value' }, [
					E('div', { 'class': 'cbi-value-field' }, [
						toggleBtn, ' ', saveBtn, ' ', dlBtn, ' ', upBtn, fileInput
					])
				])
			]),
			E('div', { 'class': 'cbi-section' }, [
				E('h3', '推荐配置参考'),
				E('pre', { style: 'white-space:pre-wrap;font-size:12px' }, RECOMMENDED_IPS)
			]),
			E('div', { style: 'margin-top:1em;text-align:center' }, [
				E('a', { href: 'https://www.linote.top', target: '_blank', rel: 'noreferrer' }, 'Lino笔记（博客）'),
				' · ',
				E('a', { href: 'https://github.com/linote99', target: '_blank', rel: 'noreferrer' }, 'Lino GitHub 主页')
			])
		]);
	},

	handleSave: null,
	handleSaveApply: null,
	handleReset: null
});
