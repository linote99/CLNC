#!/bin/sh
# JSON status for LuCI: running / mode / global / tun / rules / exit ip.
# Arg "test" also measures latency to the exit endpoint via socks5.
mode=$(uci -q get clnc.main.mode)
global=$(uci -q get clnc.main.global)
enable=$(uci -q get clnc.main.enable)
running=0
pid=$(pidof clnc 2>/dev/null | awk '{print $1}')
[ -n "$pid" ] && running=1
tun=0; [ -d /sys/class/net/tunDev ] && tun=1
rules=0; nft list table inet clnc >/dev/null 2>&1 && rules=1
exit_ip=""
latency=""
if [ "$running" = "1" ]; then
	out=$(curl -s -m 8 --socks5-hostname 127.0.0.1:1081 -w '\n%{time_total}' https://ip.sb 2>/dev/null)
	exit_ip=$(printf '%s' "$out" | sed -n '1p' | tr -d ' \r')
	latency=$(printf '%s' "$out" | tail -1 | awk '{printf "%d", $1*1000}')
fi
printf '{"enable":%s,"running":%s,"pid":"%s","mode":"%s","global":"%s","tun":%s,"rules":%s,"exit_ip":"%s","latency_ms":"%s"}\n' \
	"${enable:-0}" "$running" "$pid" "$mode" "$global" "$tun" "$rules" "$exit_ip" "$latency"
