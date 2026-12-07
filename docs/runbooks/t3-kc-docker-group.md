# Runbook: user `t3` out of the `docker` group on t3-kc

Ticket: ops-hardening/03. Nicklas runs every step below as root. Agents on t3-kc have no root and
run none of it.

## Why

Membership of the `docker` group is root-equivalent: whoever can talk to the docker socket can ask
the root daemon for a container that acts as root on the host. On t3-kc the agent user `t3` was in
that group.

## Decision

**Option 2: remove `t3` from the `docker` group and grant nothing in its place.**

The audit of t3-kc found no agent workflow that needs docker there:

- The T3 server and every provider (Claude, Grok Build, Pi) run as host processes under `t3`'s
  systemd user manager. None of them calls docker, and their logins live in `t3`'s own home.
- The repository's only docker command for verification is the `api-image` suite in
  `factory.config.json`, which is `ciOnly` and runs in GitHub Actions. Compose files and
  Dockerfiles in the repository are built by Coolify or CI, not on t3-kc.
- No systemd user unit, cron job or CI runner on t3-kc uses docker.
- The only docker objects on t3-kc were leftovers from a manual setup trial.

| Option | What still works for agents | What it protects against | Cost | Verdict |
| --- | --- | --- | --- | --- |
| 1. Rootless Docker for `t3` | All docker use, inside a user namespace | Host root via the socket | Extra packages not installed today, an AppArmor user-namespace profile on Ubuntu 24.04, a second daemon to keep up to date. Containers still reach every file `t3` owns, logins included | Rejected: nothing on t3-kc needs docker |
| 2. Remove `t3` from the group, grant nothing | Everything agents do today | Host root via the socket, completely | One command and a restart; reversible | **Chosen** |
| 3. Docker socket proxy with an allow-list | Whatever the allow-list permits | Only the calls the list blocks. Allowing container creation re-opens host mounts unless request bodies are filtered | Another root-adjacent service to run and patch | Rejected: complexity for a need that does not exist |

If a future workflow needs docker on t3-kc, reopen this decision with that workflow named. Do not
add `t3` back to the group.

## Where commands run

| Level | How to reach it |
| --- | --- |
| Host root | `ssh root@<root-host>` |
| VM root | from host root: root SSH to the VM if a key is installed, otherwise the VM's serial console (`virsh console t3-kc`) with the root password |
| VM as `t3` | from host root: the `t3` key for the VM. No root at this level |

If VM root is reachable neither way, shut the VM down from host root and apply the group change
offline (`virt-customize -d t3-kc --run-command 'gpasswd -d t3 docker'`), then start it again.

## Steps

### 1. Before (VM as `t3`)

```bash
id t3                                         # expect: ... docker
docker info --format '{{.ServerVersion}}'     # expect: a version (the socket answers)
ls -l ~/.grok/auth.json                       # Grok Build login lives in t3's home
systemctl --user is-active t3code.service     # expect: active
```

In T3 Settings > Providers, Grok Build shows authenticated. Note it.

### 2. Remove the leftovers (VM root)

Only the objects the audit named as leftovers. Never a blanket prune.

```bash
docker ps -a --format '{{.Names}} {{.Image}} {{.State}}'
docker rm -f <leftover-container>
docker volume rm <leftover-volume>
docker image rm <leftover-image>
docker ps -a; docker volume ls; docker images   # expect: empty
```

### 3. Remove the membership (VM root)

```bash
gpasswd -d t3 docker
getent group docker      # expect: docker:x:<gid>:   (no members)
```

Optional, since nothing on t3-kc uses docker: stop the daemon too.

```bash
systemctl disable --now docker.socket docker.service
```

### 4. Make it take effect (VM root)

`t3`'s systemd user manager has lingering on and keeps the group set it started with. Restarting
`t3code.service` alone is not enough; every `t3` process must start again. A reboot does that and
is also the reboot check.

1. In T3, wait until no thread is working. Threads keep their history and resume after the restart.
2. Log out every SSH session as `t3`.
3. Reboot the VM: `systemctl reboot`.

### 5. After the reboot (VM as `t3`)

```bash
id t3                                                     # expect: no docker
getent group docker                                       # expect: no members
grep Groups /proc/"$(systemctl --user show -p MainPID --value t3code.service)"/status
                                                          # expect: no docker gid
docker info --format '{{.ServerVersion}}'                 # expect: permission denied on the socket
systemctl --user is-active t3code.service                 # expect: active
```

The refused `docker info` stands for every root-equivalent docker action: they all go through the
same socket. In T3 Settings > Providers, Grok Build still shows authenticated, and a short thread
on each provider still answers.

## Rollback

`gpasswd -a t3 docker` as VM root, then the same reboot. Only with a new decision on the ticket.
