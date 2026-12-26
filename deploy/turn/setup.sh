#!/usr/bin/env bash
# Sets up Arise's own STUN/TURN server (coturn) on a fresh Ubuntu 22.04 or 24.04 machine with a public IP address.
# Run as root on that machine, either from a copy of this folder:
#   sudo TURN_DOMAIN=turn.arisetodo.com TURN_EMAIL=you@example.com bash setup.sh
# or straight from arisetodo.com:
#   curl -fsSL https://arisetodo.com/turn/setup.sh | TURN_DOMAIN=turn.arisetodo.com TURN_EMAIL=you@example.com bash
# Before running: point a DNS "A" record for TURN_DOMAIN at this machine's public IP.
# After: put the printed TURN_URLS and TURN_SECRET into Render's environment for the Arise service, then redeploy.
set -euo pipefail

: "${TURN_DOMAIN:?Set TURN_DOMAIN, e.g. turn.arisetodo.com}"
: "${TURN_EMAIL:?Set TURN_EMAIL (Let's Encrypt sends certificate notices there)}"
HERE="$(cd "$(dirname "$0")" 2>/dev/null && pwd || pwd)"
# Run straight from arisetodo.com (curl … | bash): the settings file comes from there too.
if [ ! -f "$HERE/turnserver.conf" ]; then
  HERE="$(mktemp -d)"
  curl -fsSL https://arisetodo.com/turn/turnserver.conf -o "$HERE/turnserver.conf"
fi
# The machine's own address (a route lookup on this machine; nothing outside is asked). Set PUBLIC_IP if the
# machine sits behind its host's network address translation and this shows a private address.
PUBLIC_IP="${PUBLIC_IP:-$(ip -4 route get 1.1.1.1 | awk '{for (i = 1; i <= NF; i++) if ($i == "src") print $(i + 1)}')}"
case "$PUBLIC_IP" in 10.*|192.168.*|172.1[6-9].*|172.2[0-9].*|172.3[01].*) echo "This machine's address ($PUBLIC_IP) is private: set PUBLIC_IP to its public address and run again."; exit 1;; esac
SECRET="${TURN_SECRET:-$(openssl rand -hex 32)}"

echo "== Installing coturn and certbot"
apt-get update -y
DEBIAN_FRONTEND=noninteractive apt-get install -y coturn certbot ufw

echo "== Firewall: SSH, web (for the certificate), STUN/TURN and the relay ports"
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw allow 3478/udp
ufw allow 3478/tcp
ufw allow 5349/tcp
ufw allow 5349/udp
ufw allow 49152:65535/udp
ufw --force enable

echo "== Waiting for ${TURN_DOMAIN} to point at ${PUBLIC_IP} (the DNS record; up to 30 minutes)"
for i in $(seq 1 60); do
  if getent ahostsv4 "$TURN_DOMAIN" | awk '{print $1}' | grep -qx "$PUBLIC_IP"; then echo "   it does"; break; fi
  [ "$i" = 60 ] && { echo "${TURN_DOMAIN} still doesn't point at ${PUBLIC_IP}. Check the DNS record, then run this again."; exit 1; }
  sleep 30
done
echo "== Certificate for ${TURN_DOMAIN} (TURN over TLS)"
certbot certonly --standalone --non-interactive --agree-tos -m "$TURN_EMAIL" -d "$TURN_DOMAIN"
# coturn reads the certificate as its own user, and is restarted when it renews.
chgrp -R turnserver /etc/letsencrypt/live /etc/letsencrypt/archive
chmod -R g+rX /etc/letsencrypt/live /etc/letsencrypt/archive
mkdir -p /etc/letsencrypt/renewal-hooks/deploy
printf '#!/bin/sh\nsystemctl restart coturn\n' > /etc/letsencrypt/renewal-hooks/deploy/coturn.sh
chmod +x /etc/letsencrypt/renewal-hooks/deploy/coturn.sh

echo "== coturn settings"
sed -e "s|<TURN_DOMAIN>|${TURN_DOMAIN}|g" -e "s|<TURN_SECRET>|${SECRET}|g" -e "s|<PUBLIC_IP>|${PUBLIC_IP}|g" "$HERE/turnserver.conf" > /etc/turnserver.conf
chmod 640 /etc/turnserver.conf
chgrp turnserver /etc/turnserver.conf
# coturn binds 443 for TLS: let it, without running as root.
setcap 'cap_net_bind_service=+ep' "$(command -v turnserver)"
sed -i 's/^#\?TURNSERVER_ENABLED=.*/TURNSERVER_ENABLED=1/' /etc/default/coturn 2>/dev/null || true
systemctl enable coturn
systemctl restart coturn
sleep 2
systemctl --no-pager --lines=5 status coturn || true

cat <<EOF

Done. Put these two in Render (Arise service > Environment), then redeploy:

  TURN_URLS=turn:${TURN_DOMAIN}:3478?transport=udp,turn:${TURN_DOMAIN}:3478?transport=tcp,turns:${TURN_DOMAIN}:5349?transport=tcp,turns:${TURN_DOMAIN}:443?transport=tcp
  TURN_SECRET=${SECRET}

Keep TURN_SECRET private: it's only on this machine and in Render. Changing it on both signs everyone's calls out
of the relay until their next call (logins last an hour anyway).
EOF
