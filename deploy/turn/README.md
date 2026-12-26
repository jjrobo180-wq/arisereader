# Arise's own call relay (STUN/TURN, coturn)

Video and voice calls in Arise Chat use the browser's own WebRTC. Arise's server passes along who's calling and how
to connect (`/api/team-chat/c/:conv/call/*`, `server/teamCall.ts`); the sound and video go straight between people.

Many school and phone networks block that direct connection. For those, calls need a relay: a STUN/TURN server.
This folder sets one up with [coturn](https://github.com/coturn/coturn), open-source software that runs on a
machine Arise controls. No outside calling company is involved, and the relay can't see or hear calls (WebRTC
encrypts them end to end). Arise never uses public STUN servers (Google's or anyone's).

Until a relay is set up, calls still work when both people can reach each other directly (often on the same
network, or on home networks), and the call screen says when a network is in the way.

## What it needs

- A Linux machine (Ubuntu 22.04 or 24.04) with a **public IP address** that accepts UDP. Render can't do this (it
  only carries web traffic), so it's a separate small server. 1 CPU and 1 GB of memory handle many calls at once;
  what matters most is bandwidth, since relayed video passes through it.
- A name for it, like `turn.arisetodo.com`, with a DNS "A" record pointing at the machine.

## Set it up

```sh
# on the machine, as root, with this folder copied over
sudo TURN_DOMAIN=turn.arisetodo.com TURN_EMAIL=you@example.com bash setup.sh
```

It installs coturn and a free Let's Encrypt certificate (for TURN over TLS on ports 5349 and 443), opens the
firewall for STUN/TURN (3478 UDP/TCP, 5349, 443) and the relay ports (49152–65535 UDP), writes
`/etc/turnserver.conf` from `turnserver.conf` here, and prints two values for Render:

- `TURN_URLS`: our relay's addresses
- `TURN_SECRET`: a random secret shared by Render and the relay only

Put both in Render (Arise service › Environment) and redeploy. Each person then gets a TURN login made by Arise's
server that lasts an hour (`TURN_TTL` in seconds changes it, up to a day). The relay checks it with the secret.

## Safety

`turnserver.conf` keeps the relay to calls only: it refuses to relay into private and local networks, has no admin
console, and caps how much each login and the whole server can use. Anything in `TURN_URLS` that isn't ours (a
public STUN server, an outside relay) is refused by Arise's server (`OUTSIDE_CALL_HOSTS` in `server/teamCall.ts`).

## Check it

```sh
systemctl status coturn
journalctl -u coturn -n 50
```

In a call, the call screen stops saying "Calls across school and phone networks need Arise's own call relay" once
`TURN_URLS` and `TURN_SECRET` are set.
