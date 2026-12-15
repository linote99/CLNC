#!/bin/sh
# CLNC global-TUN rules daemon (procd instance "rules").
# Waits for tunDev (created by clnc core after procd starts it — this
# cannot be done inside start_service, which only registers the
# service), then installs fwmark routing + nft mangle marking, and
# keeps re-applying if tunDev is recreated (clnc respawn).
# Arg: ipv6 mode (deny|allow)

IPV6="${1:-deny}"
GID=3004
MARK=999
TABLE=101

# fw4 forward chain is policy-drop and tunDev is in no zone, so
# LAN->tunDev forwarding is dropped unless we insert accepts into
# fw4 itself (a separate table's accept does not override fw4 drop).
# Also masquerade LAN sources into tunDev. fw4 reload wipes these,
# so check+reinsert on every loop. Rules tagged comment "clnc-*"
# for cleanup in init clear_rules.
apply_fw4() {
	nft list chain inet fw4 forward 2>/dev/null | grep -q 'clnc-lan-tun' || \
		nft insert rule inet fw4 forward iifname "br-lan" oifname "tunDev" accept comment "clnc-lan-tun" 2>/dev/null
	nft list chain inet fw4 forward 2>/dev/null | grep -q 'clnc-tun-lan' || \
		nft insert rule inet fw4 forward iifname "tunDev" oifname "br-lan" accept comment "clnc-tun-lan" 2>/dev/null
	nft list chain inet fw4 srcnat 2>/dev/null | grep -q 'clnc-nat' || \
		nft insert rule inet fw4 srcnat oifname "tunDev" masquerade comment "clnc-nat" 2>/dev/null
}

apply_rules() {
	apply_fw4
	ip link set tunDev up 2>/dev/null
	ip route replace default dev tunDev table $TABLE 2>/dev/null
	ip rule add fwmark $MARK lookup $TABLE pref 99 2>/dev/null
	if [ "$IPV6" = "deny" ]; then
		ip -6 rule add unreachable pref 99 2>/dev/null
	fi
	nft list table inet clnc >/dev/null 2>&1 && return 0
	nft -f - <<EOF
table inet clnc {
	chain output {
		type route hook output priority mangle; policy accept;
		meta mark and 0xff0000 == 0x80000 accept
		udp dport 41641 accept
		meta skgid $GID accept
		oifname { "lo", "tunDev", "tailscale0" } accept
		ip daddr { 10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16, 100.64.0.0/10, 127.0.0.0/8, 169.254.0.0/16, 224.0.0.0/4 } accept
		udp dport { 67, 68 } accept
		meta mark set $MARK
	}
	chain prerouting {
		type filter hook prerouting priority mangle; policy accept;
		iifname { "lo", "tunDev", "tailscale0" } accept
		ip daddr { 10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16, 100.64.0.0/10, 127.0.0.0/8, 169.254.0.0/16, 224.0.0.0/4 } accept
		meta mark set $MARK
	}
	chain forward {
		type filter hook forward priority filter; policy accept;
		iifname "tunDev" accept
		oifname "tunDev" accept
	}
}
EOF
}

while :; do
	if [ -d /sys/class/net/tunDev ]; then
		apply_rules
	fi
	sleep 5
done
