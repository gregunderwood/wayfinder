# Deployment

How underwoodstyles.ca runs, ships and recovers. The design rationale is in
[Roadmap.md § Phase 2](Roadmap.md#phase-2--live-on-aws); this page is the operating manual.

The stacks, the host scripts and the deploy workflow come from
[nuwa](https://github.com/gregunderwood/nuwa), the blueprint Greg's apps share. This repository
holds only what is wayfinder's own:

| Here                                                              | What it decides                                                                     |
| ----------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| [`infra/lib/config.ts`](../infra/lib/config.ts)                   | The domain, account, instance, secrets and budget the stacks are built with         |
| [`deploy/nuwa.env`](../deploy/nuwa.env)                           | The images, secrets, backup bucket and migration commands the host scripts run with |
| [`deploy/contact-notice/`](../deploy/contact-notice/)             | The host timer that emails when a [contact message](#contact-notices) arrives       |
| [`deploy/smoke-check.sh`](../deploy/smoke-check.sh)               | What must answer from outside before a deploy counts as good                        |
| [`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml) | When a deploy runs, and which nuwa version's workflow it calls                      |
| `docker-compose.yml`, `docker-compose.production.yml`, `caddy/`   | The containers and the web server                                                   |

## Shape

```
push to main ─► CI (lint, test, build, container smoke test, cdk-nag synth)
                 └─ passes ─► Deploy ─► nuwa's workflow (production environment)
                               ├─ GitHub OIDC ─► IAM role wayfinder-github-deploy
                               ├─ build arm64 images ─► ECR wayfinder/web:<sha>, wayfinder/api:<sha>
                               └─ SSM Run Command ─► EC2 host /opt/wayfinder
                                                      docker compose: caddy :80/:443 ─┬─ /api/* → api :3000 → postgres
                                                                                      └─ else   → web :4000
EBS data volume ─► /var/lib/wayfinder (Postgres data, Caddy certificates)
nightly pg_dump ─► S3 wayfinder-backups-742188596859
```

| Stack                 | Region       | Holds                                                                                                                                                     | Replaceable?                                                   |
| --------------------- | ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| `WayfinderFoundation` | ca-central-1 | Route 53 zone + records, Elastic IP, both ECR repos, the data volume, the backup bucket, GitHub OIDC provider + deploy role, `wayfinder-alerts` SNS topic | No: termination-protected; IP, ECR, volume and bucket retained |
| `WayfinderHost`       | ca-central-1 | VPC, security group (80/443 only), the t4g.small instance and its role, status-check alarms                                                               | Yes: a new host re-attaches the data volume, then redeploy     |
| `WayfinderUptime`     | us-east-1    | Route 53 HTTPS health check on the public site, its alarm, `wayfinder-uptime-alerts` topic                                                                | Yes                                                            |

The uptime stack sits in us-east-1 because Route 53 publishes health check metrics only there.

## Deploying the site

Only a push to this repository deploys, or a run started by hand. CI fails if a job in `deploy.yml`
loses that condition (`.github/scripts/check-deploy-condition.mjs`).

Merge to `main`. CI runs; if it passes, the **Deploy** workflow builds the web and API images
(each skipped if that SHA already exists in ECR, since tags are immutable). It ships them with
the compose files and `caddy/Caddyfile` from the same commit, and the host scripts from the nuwa
version that commit's `package.json` pins. On the host, `host/activate-release.sh` reads
the secrets from SSM into a root-only `.env`, installs the backup timer, pulls the images and runs
`host/release.sh`, then the after-release command in `deploy/nuwa.env`: `caddy reload`, and installing
the [contact notice](#contact-notices) timer. A reload validates the new Caddyfile and
keeps serving the old config if it is invalid, which fails the deploy without dropping the site.
Caddy mounts the `caddy/` directory rather than the file, because a single-file bind mount stays
pinned to the copy a deploy replaces. `deploy/smoke-check.sh` then checks `/`, `/work`, `/sitemap.xml`, a 404, the
HTTP→HTTPS redirect, `X-Robots-Tag` on `/admin`, and `/api/health` (`databaseReachable: true`)
from outside, over the real certificate.

Both images share one tag, the git SHA. A deploy refuses to start if the data volume is not
mounted, so Postgres can never quietly write to the root disk. `release.sh` then:

1. **Backs up** to `postgres/<timestamp>-pre-deploy-<sha>.dump` in the backup bucket, so there is
   a restore point from just before every release. A failed backup stops the deploy.
2. **Migrates with the new API image** (`node main.js migrate:run`) while the old containers
   still serve. It first checks that `DATA_ENCRYPTION_KEY` can read the stored data, and
   [stops the deploy if it cannot](#a-release-refused-for-its-key). If a migration fails, it rolls
   itself back, any earlier ones from the same run are reverted, and the deploy stops with the old
   release serving.
3. **Switches** every container and waits for its healthcheck.
4. **If the new release never becomes healthy,** it restores the previous images, then reverts
   exactly the migrations it applied, still with the new image (only it has their `down`), and
   fails the workflow. Images go first because the old API runs on the new schema, while the new
   API would not run on the old one. The log says what it restored and reverted, and starts a
   line with `ROLLBACK INCOMPLETE` if any part of that failed.

This works because migrations expand before they contract
([Code Quality](Code%20Quality.md#-expand-then-contract)): the previous images can always run on
the schema the new release left. CI runs both failure paths against the compose stack on every PR,
with nuwa's `release.sh` and a deliberately broken API image, and runs the smoke check there too.

## Rolling back

Actions → **Deploy** → _Run workflow_ → paste the full SHA of the commit to go back to. That
image is already in ECR, so nothing is rebuilt. The last 20 images are kept. From a terminal:

```bash
gh workflow run Deploy -f sha=<full commit sha>
```

Going back to a release from before contact notices leaves their timer running once more; it finds
that the API has no such command and removes itself, within two minutes. API images from before
2026-10-28 do not say so: there the timer keeps failing, and `systemctl disable --now
wayfinder-contact-notice.timer` stops it.

### Going back to before nuwa

The Deploy workflow cannot release a commit from before nuwa was adopted, one with no
`deploy/nuwa.env` in it. The run stops at _Read the nuwa config_, before it signs in to AWS, and
the site is untouched. The scripts already on the host can release those images, which are still in
ECR, so do it from [a shell there](#getting-a-shell), as root, in `/opt/wayfinder`:

```bash
host/activate-release.sh <full commit sha> 742188596859.dkr.ecr.ca-central-1.amazonaws.com
```

It is the command a deploy runs, so it backs up, waits for health and rolls back on failure in the
same way. It keeps today's compose files and Caddyfile, so an image from long before nuwa may
never become healthy under them. Nothing runs the smoke check afterwards, so look at the site.

`host/activate-release.sh` is on the host only once a nuwa deploy has unpacked there. If the first
one stops before that, the previous release is still serving; to change it, revert the nuwa commit
on `main`, which deploys with the old scripts.

### A release refused for its key

`DATA_ENCRYPTION_KEY does not match the stored data` means that nothing stored can be read with the
key the release was given. Nothing is lost yet.

**Do not roll back, and do not deploy or merge until a step below says so.** A release from before this
check would start with the wrong key, store messages nobody can read, and replace the last copies of
the right key on the host.

The log names keys by id, never by value:

```text
it is key <current id>, and the data was encrypted with key <earlier id>
```

- **From a deploy**, the old release is still serving with its own key, and nothing was migrated.
- **From the API starting**, such as after restoring a backup made under another key, the API is down
  and Docker keeps retrying it. Project pages answer 503, and the form cannot send.

The way out is to put the earlier key back. Write down the earlier id from the log, then look in the
two places below, in order. No command here puts a key in the shell history.

#### Look for the key in Parameter Store

On your own machine:

1. List the versions. You see a number and a date for each:

   ```bash
   aws ssm get-parameter-history --profile wayfinder --region ca-central-1 \
     --name /wayfinder/production/data-encryption-key --query 'Parameters[].[Version,LastModifiedDate]'
   ```

2. Print the id of each version, newest first. You see 8 characters, not the key:

   ```bash
   aws ssm get-parameter --profile wayfinder --region ca-central-1 --with-decryption \
     --name /wayfinder/production/data-encryption-key:<version> --query Parameter.Value --output text |
     xxd -r -p | sha256sum | cut -c1-8
   ```

   **No version has the earlier id?** Stop here and [look on the host](#look-for-the-key-on-the-host).

3. Make the version with the earlier id current again. You see a new version number:

   ```bash
   aws ssm put-parameter --profile wayfinder --region ca-central-1 --type SecureString --overwrite \
     --name /wayfinder/production/data-encryption-key --value "$(
       aws ssm get-parameter --profile wayfinder --region ca-central-1 --with-decryption \
         --name /wayfinder/production/data-encryption-key:<version> --query Parameter.Value --output text
     )"
   ```

4. Run the Deploy workflow. The host reads the key only during a deploy.
5. Sign in to the site. If it works, you are done.

#### Look for the key on the host

After a refused deploy the serving release's key is still here, in `.env` and in its container.

1. Open [a shell on the host](#getting-a-shell), as root, in `/opt/wayfinder`.
2. Save every copy the host has, in a file only root can read. It is safe to run twice. You see how
   many copies were saved; **if it is 0, stop**, because something is wrong with the command:

   ```bash
   (umask 077 && { cat .env*; docker ps -aq | xargs docker inspect \
     --format '{{range .Config.Env}}{{println .}}{{end}}'; } >>/root/wayfinder-env-copies)
   grep -c '^DATA_ENCRYPTION_KEY=' /root/wayfinder-env-copies
   ```

3. Print the id of each key saved. You see 8 characters a line, not the keys:

   ```bash
   sed -n 's/^DATA_ENCRYPTION_KEY=//p' /root/wayfinder-env-copies | sort -u |
     while read -r saved_key; do
       printf "$(sed 's/../\\x&/g' <<<"$saved_key")" | sha256sum | cut -c1-8
     done
   ```

   **None is the earlier id?** Stop here and read [When the earlier key is
   gone](#when-the-earlier-key-is-gone).

4. Show the keys, in the same order as their ids, and copy the one whose id matched:

   ```bash
   sed -n 's/^DATA_ENCRYPTION_KEY=//p' /root/wayfinder-env-copies | sort -u
   ```

5. On your own machine, run this and paste the key at the prompt, which does not show it. You see a
   new version number:

   ```bash
   read -rsp 'Key: ' data_encryption_key && aws ssm put-parameter --profile wayfinder \
     --region ca-central-1 --type SecureString --overwrite \
     --name /wayfinder/production/data-encryption-key --value "$data_encryption_key"
   ```

6. Forget it in that terminal:

   ```bash
   unset data_encryption_key
   ```

7. Run the Deploy workflow, then sign in to the site. If it works, remove the saved copies on the
   host: `rm /root/wayfinder-env-copies`.

#### If the log says `Could not check DATA_ENCRYPTION_KEY`

The API started without an answer, so it may be running with a wrong key. Sign in to the site, in a
private window. **If that works, the key is right** and there is nothing to do. If it does not:

1. Open [a shell on the host](#getting-a-shell), as root, in `/opt/wayfinder`.
2. Stop the API, so it stores no more messages under a wrong key:

   ```bash
   docker compose stop api
   ```

3. Find the earlier id, which this log does not give. You see it on the `admin` line, after `v1:`:

   ```bash
   docker compose exec -T postgres psql -U wayfinder -d wayfinder \
     -c "SELECT 'admin' AS stored, left(encrypted_email, 12) AS starts_with FROM admin_users"
   ```

4. Look for the key with that id [in Parameter Store](#look-for-the-key-in-parameter-store), then [on
   the host](#look-for-the-key-on-the-host).

### When the earlier key is gone

**Stop. Most of the time the key is not gone.** Go on only when all of these are true:

- **Signing in to the site does not work**, tried in a private window. If it works, the key being
  served is the good one: go back and [take it from the host](#look-for-the-key-on-the-host).
- **You looked in [Parameter Store](#look-for-the-key-in-parameter-store) and [on the
  host](#look-for-the-key-on-the-host)**, and no id there is the earlier id. The host's part also
  saved the copies that the last step here would replace.
- **No copy is anywhere else**: a password manager, another machine, whoever made the backup.
- **If this began with a restore**, no backup made under the current key would do instead.

Not sure? Stop here; waiting deletes nothing. What follows replaces the admin account, the only thing
that has to go. **It deletes no message**: they stay in the database, unreadable, and can be read
again if the key turns up. Projects are not encrypted.

1. Open [a shell on the host](#getting-a-shell), as root, in `/opt/wayfinder`.
2. Stop the API. Project pages answer 503 until the last step:

   ```bash
   docker compose stop api
   ```

3. Take a backup. You see `Backed up to s3://…`; **if not, stop**. It expires after 30 days, so
   download it if you may need it for longer:

   ```bash
   (set -a && . /etc/wayfinder/backup.env && set +a && host/backup-database.sh before-new-admin)
   ```

4. Count what is stored under each key. This changes nothing:

   ```bash
   docker compose exec -T postgres psql -U wayfinder -d wayfinder <<'SQL'
   SELECT 'admin' AS stored, left(encrypted_email, 12) AS starts_with, count(*) FROM admin_users GROUP BY 2
   UNION ALL
   SELECT 'messages', left(encrypted_name, 12), count(*) FROM contact_messages GROUP BY 2;
   SQL
   ```

   You see one `admin` line, and a `messages` line for each key: `v1:`, the key's id, then `:`. **If
   any line has the current id, or the id of a key you found, stop**: that key still reads something.
   With no `admin` line, skip the next step.

5. Delete the admin account, putting in what its line starts with. You see `DELETE 1`. **`DELETE 0`
   means nothing was deleted**, because the value is not the one in the table:

   ```bash
   grep -q '^DATA_ENCRYPTION_KEY=' /root/wayfinder-env-copies && docker compose exec -T postgres \
     psql -U wayfinder -d wayfinder -v starts_with='<starts_with of the admin line>' <<'SQL'
   DELETE FROM admin_users WHERE left(encrypted_email, 12) = :'starts_with';
   SQL
   ```

   If you see no `DELETE` at all, no key was saved: go back and [save them](#look-for-the-key-on-the-host).

6. Create the admin again under the key in Parameter Store, typing the password at the prompt. You see
   `Admin created.` This too runs only if the keys were saved:

   ```bash
   grep -q '^DATA_ENCRYPTION_KEY=' /root/wayfinder-env-copies &&
     DATA_ENCRYPTION_KEY=$(aws ssm get-parameter --region ca-central-1 --with-decryption \
       --name /wayfinder/production/data-encryption-key --query Parameter.Value --output text) \
     docker compose run --rm api node main.js create-admin --email <address>
   ```

7. Run the Deploy workflow, which gives the API the same key and starts it.
8. Sign in to the site. The old messages are listed as unreadable.

**Keep the saved copies until you are certain their keys read nothing**, then delete them on the host
with `rm /root/wayfinder-env-copies`. Do not leave the file for good: it also holds the database
password and the secret that signs sessions. It is on the host's own disk, so a replaced host loses it.

The unreadable messages can go at the same time, one by one in the admin. Any left are deleted 12 months
after they arrived.

**If the earlier key turns up after all**, put it back and the old messages can be read again. The new
admin and every message since then become the unreadable ones, so signing in fails until you replace the
admin once more: repeat the steps above, where the `messages` lines with the current id are now expected.

### What a rollback leaves alone

A rollback puts the old images back but leaves the schema as it is, which expand-then-contract makes
safe. To undo a migration as well, revert it from a shell on the host **before** redeploying,
while the newer image (the only one that knows its `down`) is still running:
`docker compose run --rm api node main.js migrate:revert`, once per migration. For a data change
no `down` can undo, restore the pre-deploy backup (below).

## Changing the infrastructure

Infrastructure is **not** deployed by CI. CI only synthesizes it and runs the cdk-nag checks.
Changes go out by hand, after reading the diff:

```bash
aws login --profile wayfinder --region ca-central-1   # browser sign-in with MFA
cd infra
npx cdk diff                                          # read it
npx cdk deploy WayfinderHost                          # or WayfinderFoundation / WayfinderUptime
```

- **Changing the host's user data replaces the instance** (`userDataCausesReplacement`).
  The site is down until the new host has the data volume and a deploy, so follow
  [Replacing the host](#replacing-the-host).
- **The AMI is pinned** in `cdk.context.json`. To move to a newer Amazon Linux, delete that
  entry, synth and deploy (this also replaces the instance).
- **Construct IDs are resource identities.** Renaming one replaces the resource; always diff.
  `infra/lib/stacks.spec.ts` lists what production runs on: the stack names, and the ID and the
  replacement-forcing settings of the zone, IP, volume, bucket, image repositories, alert topics,
  network and host. It fails when one changes, so a deliberate replacement edits it in the same PR.

### Moving to a new nuwa version

nuwa is pinned in two places, and both change in the same PR: the `nuwa` entry in `package.json`,
which the stacks and host scripts come from, and the `uses:` line in
`.github/workflows/deploy.yml`, pinned by commit because that job holds AWS credentials and a tag can
move. CI fails if they name different versions (`.github/scripts/check-nuwa-pins.sh`). Dependabot is
told to leave nuwa alone, because it would move only the second.

1. Read the [release notes](https://github.com/gregunderwood/nuwa/releases), then run
   `npm install --save-dev github:gregunderwood/nuwa#v<version>`. Editing `package.json` and running
   `npm install` keeps the old nuwa. Then put the commit that `package-lock.json` now names for nuwa on
   the `uses:` line, with the version in the comment after it.
2. Run `.github/scripts/compare-infra-with-main.sh`, which synthesizes the stacks at the merge
   base and on the branch, each with the nuwa it pins, and prints every difference. It needs no AWS
   access.
3. Run `npx cdk diff` in `infra/`, and expect only what the release notes announce.

## Replacing the host

A change to the host's launch template, user data or AMI makes `cdk deploy` replace the instance. The
Elastic IP, data volume, images, backups, secrets, DNS and alert topics are in `WayfinderFoundation` or
Parameter Store, and stay. Everything on the old host's own disk goes: `/opt/wayfinder`, its logs and
anything put there by hand.

**Expect the site to be down for 10 to 15 minutes, and set aside an hour.** Most of it is the new host
installing Docker, about 3½ minutes, and the first deploy onto it, about 4. A new t4g host starts with
no CPU credits, so both are slower than usual.

How the volume moves: CloudFormation starts the new host, moves the Elastic IP to it, then terminates
the old host. The new host asks for the volume every 10 seconds for 30 minutes, and gets it once the
old one has let go. Caddy's certificates are on the volume too, so none is issued again.

**There is no way back to the old host once `cdk deploy` starts deleting it**, about 30 seconds in. That
is why every check that can fail comes before it.

### Before: nothing here takes the site down

1. **Merge the change and let it deploy to the old host.** That tries a new nuwa's scripts on a host that
   works, and puts the images the new host needs in ECR. If that deploy fails, stop here.
2. **Take main and its packages**, on your own machine, because the stacks come from the nuwa that
   `npm ci` installs:

   ```bash
   git switch main && git pull && npm ci
   aws login --profile wayfinder --region ca-central-1
   ```

3. **Read the diff.** Only `WayfinderHost` may differ, and in it only the launch template and what follows
   from it: the instance, the Elastic IP's association and the alarms. **If anything else is replaced or
   destroyed, stop.** If it shows nothing at all, `npm ci` did not run:

   ```bash
   cd infra && npx cdk diff
   ```

4. **Check that no deploy is running or on its way**, and merge nothing until the end. A CI run on main
   starts a deploy when it ends, and that would start the old host's containers again. Every line must
   say `completed`, and the newest commit must have both a `CI` and a later `Deploy`:

   ```bash
   gh run list --branch main --limit 6
   ```

5. **Sign in to the site and open a message.** Then open [a shell on the host](#getting-a-shell) and write
   down the running release:

   ```bash
   grep '^IMAGE_TAG=' .env
   ```

6. **Take a backup, for the drill.** It prints its key, from `postgres/` to `.dump`:

   ```bash
   set -a && . /etc/wayfinder/backup.env && set +a
   host/backup-database.sh before-new-host
   ```

7. **Prove that it restores**, into a scratch database. The two lines of counts must be the same. The
   last command must say `No migrations were pending`, and must not mention `DATA_ENCRYPTION_KEY`:

   ```bash
   drill_backup_key=postgres/<the rest of the key>
   host/restore-database.sh "$drill_backup_key" wayfinder_restore_drill
   for database in wayfinder wayfinder_restore_drill; do
     docker compose exec -T postgres psql -U wayfinder -d "$database" -tAc 'SELECT
       (SELECT count(*) FROM projects), (SELECT count(*) FROM admin_users),
       (SELECT count(*) FROM contact_messages), (SELECT count(*) FROM migrations)'
   done
   docker compose run --rm -e DATABASE_NAME=wayfinder_restore_drill api node main.js migrate:run
   ```

8. **Drop the scratch database:**

   ```bash
   docker compose exec -T postgres dropdb -U wayfinder wayfinder_restore_drill
   ```

### The replacement

1. **Look for deploys once more**, as in step 4 above. Every line still says `completed`.

2. **Stop the site, take the last backup, then stop Postgres**, on the old host. **The site is down from
   here.** Nothing can be written after the first command, so this backup has everything. **Write down its
   key: it is the one to restore if anything goes wrong.** If it does not say `Backed up to`, stop here:
   `docker compose start --wait` brings the site back:

   ```bash
   docker compose stop caddy web api
   set -a && . /etc/wayfinder/backup.env && set +a
   host/backup-database.sh last-before-new-host && docker compose stop && sync
   ```

3. **Snapshot the volume**, on your own machine. Write down the id it prints; there is no need to wait for
   it. It is the second way back, should the backup not restore:

   ```bash
   volume_id=$(aws ec2 describe-volumes --profile wayfinder --region ca-central-1 \
     --filters Name=tag:Name,Values=wayfinder-data --query 'Volumes[0].VolumeId' --output text)
   aws ec2 create-snapshot --profile wayfinder --region ca-central-1 --volume-id "$volume_id" \
     --description 'wayfinder-data before replacing the host' --query SnapshotId --output text
   ```

4. **Replace the host**, from `infra/`. You see `✅  WayfinderHost` after a minute or two. Do not stop it:

   ```bash
   npx cdk deploy WayfinderHost --exclusively
   ```

   **If it fails and rolls back**, or says `no changes`, the old host is still there. Start its containers
   again, and the site is back:

   ```bash
   docker compose start --wait
   ```

5. **Wait for the new host to take the volume.** About 4 minutes after it starts, you see `attached` and the
   new host's id, which `cdk deploy` printed as `InstanceId`:

   ```bash
   aws ec2 describe-volumes --profile wayfinder --region ca-central-1 --volume-ids "$volume_id" \
     --query 'Volumes[0].Attachments[].[State,InstanceId]' --output text
   ```

6. **Check that it is the same data**, from a shell on the **new** host. You see `status: done`, then `caddy`
   and `postgres` among the folders. **If they are missing, do not deploy**: see
   [below](#if-the-new-host-does-not-take-the-volume). At `status: error`, go there at once; waiting
   changes nothing.

   ```bash
   sudo cloud-init status --wait && sudo ls /var/lib/wayfinder
   ```

7. **Deploy the same release to it, only once step 6 has shown `caddy` and `postgres`.** Nothing
   is built, because its images are in ECR. The site is back when _Roll out_ ends. Check that the run you
   are watching started just now:

   ```bash
   gh workflow run Deploy && sleep 10
   gh run list --workflow Deploy --event workflow_dispatch --limit 1
   gh run watch "$(gh run list --workflow Deploy --event workflow_dispatch --limit 1 \
     --json databaseId --jq '.[0].databaseId')"
   ```

8. **Read what _Roll out_ says about the database.** `No migrations were pending.` with no
   `Could not check` above it means that the data came along and its encryption key was checked against it.
   A key that does not match stops the deploy.

   - **`Could not check DATA_ENCRYPTION_KEY against the stored data`:** the key was not checked. Stop and look:
     run `docker compose stop caddy` on the new host, read the rest of that line, and check again with
     `docker compose run --rm api node main.js migrate:run`. Start `caddy` only once that is clean.
   - **`Applied` and a list of migrations:** the database was empty. Go to
     [what to restore](#restoring-the-data-on-the-new-host).

If the deploy stops with `the data volume is not mounted`, step 6 was skipped; do that and run it again. If
the release never becomes healthy, **run the same one again first**: a new host is slow, and a release has
three minutes. Only then try an earlier commit, with `-f sha=<full commit sha>`. If it fails twice with no
`Backed up to` line in _Roll out_, Postgres did not start on the data: follow
[Restoring the data on the new host](#restoring-the-data-on-the-new-host).

### After

- **The site:** the pages, signing in, and a message from before the move.
- **The contact form:** send a message; the email comes within two minutes, through `wayfinder-alerts`.
  `wayfinder-uptime-alerts` proved itself when the site went down and came back.
- **The timers**, on the new host. You see `wayfinder-backup.timer` and `wayfinder-contact-notice.timer`, and
  a line from the backup that starts `Backed up to`:

  ```bash
  systemctl list-timers 'wayfinder-*'
  systemctl start wayfinder-backup && journalctl -u wayfinder-backup --since -5min
  ```

- **Containers cannot reach the host's role, and the host can.** You see `blocked` twice, then `200`:

  ```bash
  for service in api web; do
    docker compose exec -T "$service" node -e "fetch('http://169.254.169.254/latest/api/token', {
      method: 'PUT', headers: { 'X-aws-ec2-metadata-token-ttl-seconds': '60' }, signal: AbortSignal.timeout(5000),
    }).then((answer) => console.log('REACHED', answer.status), () => console.log('blocked'))"
  done
  curl -s -o /dev/null -w '%{http_code}\n' -X PUT -H 'X-aws-ec2-metadata-token-ttl-seconds: 60' \
    http://169.254.169.254/latest/api/token
  ```

- **One host is left**, and `npx cdk diff` shows no differences:

  ```bash
  aws ec2 describe-instances --profile wayfinder --region ca-central-1 \
    --filters Name=tag:wayfinder:role,Values=web \
    --query 'Reservations[].Instances[].[InstanceId,State.Name]' --output text
  ```

- **Emails to expect:** the uptime check failing and recovering, and `wayfinder-web-cpu-credits` about 15
  minutes after the start, back to OK within the hour as credits build up.
- **A week later**, delete the snapshot:
  `aws ec2 delete-snapshot --profile wayfinder --region ca-central-1 --snapshot-id <id>`.

### If the new host does not take the volume

Look at the volume again with step 5 of [the replacement](#the-replacement). `$volume_id` was set in step 3,
on your own machine:

- **Attached to the old host:** it is still shutting down. After 10 minutes, take the volume away from it,
  on your own machine, and the new host picks it up:

  ```bash
  aws ec2 detach-volume --profile wayfinder --region ca-central-1 --volume-id "$volume_id"
  ```

- **Attached to nothing:** normal for the first minutes, while the new host installs Docker. Ask it, from a
  shell there, and do nothing while it says `running`:

  ```bash
  cloud-init status
  ```

  At `error`, act at once: its setup stopped early, most likely on a failed download. Read
  `/var/log/cloud-init-output.log`. If `mountpoint /var/lib/wayfinder && ls /var/lib/wayfinder` already
  shows `caddy` and `postgres`, go on with step 7. If step 5 already shows the volume attached to the new
  host, do not run the setup again: mount it as in the next point, and check again. Otherwise run the setup
  again. It formats the volume only if it finds nothing on it:

  ```bash
  bash /var/lib/cloud/instance/user-data.txt
  ```

  When it works, its last line is `+ mount /var/lib/wayfinder`, with no error after it.
  **`cloud-init status` still says `error`**, because it reports the first boot, so check this instead of
  step 6:

  ```bash
  mountpoint /var/lib/wayfinder && ls /var/lib/wayfinder
  ```

  You see `/var/lib/wayfinder is a mountpoint`, then `caddy` and `postgres` among the folders. Go on with
  step 7.

- **Attached to the new host, but `caddy` and `postgres` are missing:** run `mountpoint /var/lib/wayfinder`.
  If it is not mounted, mount it. The setup may have stopped before it wrote the `/etc/fstab` line, so this
  adds it if it is missing:

  ```bash
  mkdir -p /var/lib/wayfinder
  grep -q /var/lib/wayfinder /etc/fstab ||
    echo 'LABEL=wayfinder-data /var/lib/wayfinder ext4 defaults,nofail 0 2' >> /etc/fstab
  mount /var/lib/wayfinder
  ```

  **If it is mounted and empty, it was formatted**: restore the data.

### Restoring the data on the new host

**Use the last backup** if the volume was formatted, or Postgres will not start on it. It has the whole
database. **Use the snapshot** only if that backup does not restore. It is the volume as it was after
everything stopped, certificates included.

**From the backup**, on the new host. If Postgres does not start on the data, first stop every container,
so that none keeps using the folder, and move it aside:

```bash
docker ps --quiet | xargs --no-run-if-empty docker stop
mv /var/lib/wayfinder/postgres /var/lib/wayfinder/postgres-broken
```

1. Run the Deploy workflow, which makes an empty database.
2. Restore the backup from step 2 of [the replacement](#the-replacement), **not the one from the drill**,
   then sign in to the site:

   ```bash
   cd /opt/wayfinder
   set -a && . /etc/wayfinder/backup.env && set +a
   last_backup_key=postgres/<the rest of the last backup's key>
   docker compose stop api
   host/restore-database.sh "$last_backup_key" wayfinder && docker compose up -d --wait api
   ```

After a format, Caddy also asks Let's Encrypt for two new certificates, which its limit of five of the same
a week allows.

**From the snapshot**, by copying its files onto the volume the host already has. The snapshot becomes a
second, temporary volume, so `WayfinderFoundation` is not touched and still names the right one.

1. Make the temporary volume, on your own machine, in the host's zone, and attach it:

   ```bash
   aws ec2 wait snapshot-completed --profile wayfinder --region ca-central-1 --snapshot-ids <snapshot id>
   temporary_volume_id=$(aws ec2 create-volume --profile wayfinder --region ca-central-1 \
     --availability-zone ca-central-1a --volume-type gp3 --snapshot-id <snapshot id> \
     --query VolumeId --output text)
   aws ec2 wait volume-available --profile wayfinder --region ca-central-1 --volume-ids "$temporary_volume_id"
   aws ec2 attach-volume --profile wayfinder --region ca-central-1 --volume-id "$temporary_volume_id" \
     --instance-id <new instance id> --device /dev/sdg
   echo "$temporary_volume_id"
   ```

2. Copy the files, on the new host. Both volumes carry the same label, so this mounts the temporary one by
   its id. The second line must print a number; if it fails, nothing has been changed:

   ```bash
   temporary_volume_id=<the id from step 1>
   snapshot_device=/dev/disk/by-id/nvme-Amazon_Elastic_Block_Store_${temporary_volume_id/-/}
   mkdir -p /mnt/snapshot && mount -o ro "$snapshot_device" /mnt/snapshot
   cat /mnt/snapshot/postgres/18/docker/PG_VERSION
   ```

   Then, with nothing running on the volume, put them in place of what is there:

   ```bash
   docker ps --quiet | xargs --no-run-if-empty docker stop
   mkdir -p /var/lib/wayfinder/replaced
   for folder in postgres caddy; do
     { [ ! -e "/var/lib/wayfinder/$folder" ] || mv "/var/lib/wayfinder/$folder" /var/lib/wayfinder/replaced/; } &&
       cp -a "/mnt/snapshot/$folder" /var/lib/wayfinder/
   done
   sync && umount /mnt/snapshot
   ```

3. Detach and delete the temporary volume, on your own machine. Left attached, it could be mounted instead
   of the real one after a restart:

   ```bash
   aws ec2 detach-volume --profile wayfinder --region ca-central-1 --volume-id "$temporary_volume_id"
   aws ec2 wait volume-available --profile wayfinder --region ca-central-1 --volume-ids "$temporary_volume_id"
   aws ec2 delete-volume --profile wayfinder --region ca-central-1 --volume-id "$temporary_volume_id"
   ```

4. Run the Deploy workflow, and sign in. Once all is well, delete `/var/lib/wayfinder/replaced`.

**If the volume itself cannot be written to**, do not swap in another one by hand: both stacks would still
name the old one, and the next host would attach that. Keep the snapshot and the backup, and move the stacks
to a new volume in a reviewed change, with the site down until then.

### If the new host will not work at all

Change what is wrong and run `cdk deploy` again: the volume moves in the same way. Undoing the limit on containers needs no new host:

```bash
aws ec2 modify-instance-metadata-options --profile wayfinder --region ca-central-1 \
  --instance-id <id> --http-put-response-hop-limit 2
```

## Getting a shell

There is no SSH and no key. Use Session Manager, which needs the
[Session Manager plugin](https://docs.aws.amazon.com/systems-manager/latest/userguide/session-manager-working-with-install-plugin.html).
Run these one at a time, because the first two each open a new shell:

```bash
aws ssm start-session --profile wayfinder --region ca-central-1 --target <instance id>   # WayfinderHost.InstanceId
sudo -i
cd /opt/wayfinder
docker compose ps
docker compose logs --tail 100 api
```

Or the EC2 console → the instance → _Connect_ → _Session Manager_.

## Health and alerts

| Watch                              | What happens                                                                                                       |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Container healthchecks             | Gate every deploy; a failed release reverts its migrations and restores the previous images                        |
| System status check (AWS hardware) | Alarm **recovers** the instance onto new hardware, same ID, IP and disk; emails                                    |
| Instance status check (hung OS)    | Alarm **reboots** the instance; Docker restarts the containers; emails                                             |
| CPU credits below 20               | Emails. Standard credits mean the host slows down under load rather than billing for surplus CPU                   |
| Route 53 HTTPS check, 3 regions    | Emails if `https://underwoodstyles.ca/` fails for 2 minutes, and again when it recovers                            |
| AWS Budgets                        | Emails on actual or forecast monthly spend over budget (set up in the console, step 2.1)                           |
| `dnf-automatic`                    | Applies security updates daily                                                                                     |
| Docker log rotation                | 3 × 10 MB per container, so logs cannot fill the disk                                                              |
| Contact notices                    | `wayfinder-contact-notice.timer`; emails after 15 minutes of failing, so also when the API or its database is down |
| Nightly database backup            | `wayfinder-backup.timer`; a failed run emails through `wayfinder-alerts`                                           |

Alerts go to two SNS topics. Email subscriptions are added from the CLI so the address stays
out of this public repository; each sends a confirmation email that must be clicked:

```bash
aws sns subscribe --profile wayfinder --region ca-central-1 --protocol email \
  --topic-arn arn:aws:sns:ca-central-1:742188596859:wayfinder-alerts --notification-endpoint <email>
aws sns subscribe --profile wayfinder --region us-east-1 --protocol email \
  --topic-arn arn:aws:sns:us-east-1:742188596859:wayfinder-uptime-alerts --notification-endpoint <email>
```

A topic accepts a notice even when nobody is subscribed, so check that each has a confirmed address:

```bash
aws sns get-topic-attributes --profile wayfinder --region ca-central-1 \
  --topic-arn arn:aws:sns:ca-central-1:742188596859:wayfinder-alerts --query Attributes.SubscriptionsConfirmed
```

### Contact notices

Every two minutes `wayfinder-contact-notice.timer` runs `deploy/contact-notice/announce.sh` on the
host. It asks the API's container which messages are waiting (`node main.js contact-notice:waiting`):
those not yet announced, read or archived. It publishes how many to `wayfinder-alerts` with a link to
`/admin/messages`, then marks those messages announced (`contact-notice:announced`). It runs on the
host because only the host may publish, and the API side is a command rather than an endpoint, so
nothing about it can be reached from outside.

- **Marked only once accepted.** A refused notice leaves its messages waiting for the next run. An
  accepted one is kept on disk until its messages are marked, so a failure in between does not
  announce them again. Only losing the host, or the topic's answer, at that moment could.
- **Nothing a sender typed leaves the database.** The script handles message ids and a count.
- **Reverting its migration forgets what was announced.** After `migrate:revert` and a redeploy, every
  message still unread and not archived is announced again, in one email.
- **A flood is held back:** at most 3 emails an hour and 10 a day (`NOTICE_LIMITS`). The rest wait
  and go out as one. Deleting announced messages also forgets the notices they were in.
- **It waits while a release runs,** which it knows from the `.env.previous` nuwa keeps until the
  release is healthy or rolled back. A restore stops the API, so runs then fail and are retried.
  Messages announced after the restored backup was taken may be announced once more.
- **A failure is retried every run,** and one that lasts 15 minutes emails once, then daily. **Two
  kinds of failure send no email:** the topic refusing everything, and the script stopping before it
  can report, such as when `/etc/wayfinder/contact-notice.env` is missing. They show only on the host,
  in `systemctl status wayfinder-contact-notice` and `journalctl -u wayfinder-contact-notice`. The
  messages are unaffected, and unread at `/admin/messages`.
- **The deploy installs it,** through `RELEASE_FILES` and `AFTER_RELEASE_COMMAND` in
  `deploy/nuwa.env`, because user data would replace the host. nuwa can install an app's own units
  through `HOST_UNITS`, which this does not use yet. `AFTER_RELEASE_COMMAND` repeats nuwa's default,
  which it replaces; CI checks that they match. If the timer cannot be installed, the release still
  counts as good, and the Deploy run and an email say that email notices are not installed.

```bash
systemctl list-timers wayfinder-contact-notice.timer
journalctl -u wayfinder-contact-notice --since today
systemctl start wayfinder-contact-notice              # run it now
```

CI runs `.github/scripts/test-contact-notice.sh` against the real API, and
`.github/scripts/test-contact-notice-install.sh` through nuwa's own deploy scripts. Both use the
stand-in AWS command in `.github/scripts/fake-aws`, and run on your machine too.

## The database

- **Data** lives on a 10 GB encrypted EBS volume in `WayfinderFoundation`, mounted at
  `/var/lib/wayfinder` (`postgres/`, and `caddy/` for certificates). It survives host
  replacement and stack deletion.
- **The password** is the SSM SecureString `/wayfinder/production/database-password`, created
  once from the CLI so it never appears in the repo, GitHub or a terminal:

  ```bash
  aws ssm put-parameter --profile wayfinder --region ca-central-1 --type SecureString \
    --name /wayfinder/production/database-password --value "$(openssl rand -hex 32)"
  ```

  Changing it means also running `ALTER USER wayfinder PASSWORD '…'` in Postgres; the volume
  keeps the old one.

- **The API's secrets** are two more SecureStrings beside it, created the same way before the
  first deploy that needs them:

  ```bash
  for name in jwt-secret data-encryption-key; do
    aws ssm put-parameter --profile wayfinder --region ca-central-1 --type SecureString \
      --name /wayfinder/production/$name --value "$(openssl rand -hex 32)"
  done
  ```

  Changing `jwt-secret` signs every session out. **Never change `data-encryption-key`**: the
  encrypted columns can only be read with the key that wrote them, and backups hold the same
  ciphertext, so a lost key is lost data. A deploy with a changed one
  [is refused](#a-release-refused-for-its-key).

- **Backups** run nightly at 10:30 UTC: `pg_dump` to the data volume, checked with
  `pg_restore --list`, then uploaded to `s3://wayfinder-backups-742188596859/postgres/<timestamp>.dump`.
  Every deploy adds one named `<timestamp>-pre-deploy-<sha>.dump`. `latest` skips those, since after a
  lost volume the newest is of an empty database; restore one by its key.
  The bucket is private, SSL-only, versioned, and expires backups after 30 days. The host can
  write and read backups but not delete them.
- **Restoring**, from a shell on the host:

  ```bash
  set -a && . /etc/wayfinder/backup.env && set +a && cd /opt/wayfinder
  host/backup-database.sh                               # take one now
  host/restore-database.sh latest wayfinder_restore_drill   # into a scratch database
  docker compose stop api                               # before restoring over production:
  host/restore-database.sh latest wayfinder && docker compose start api
  ```

  Then sign in to the site: a backup made under another key
  [stops the API](#a-release-refused-for-its-key), or leaves `Could not check DATA_ENCRYPTION_KEY` in
  its log.

- **The admin account** is created once, from a shell on the host, with the password typed at the
  prompt so it never reaches history or a log:

  ```bash
  docker compose exec api node main.js create-admin --email <address>
  docker compose exec api node main.js create-admin --email <address> --reset-password   # locked out
  ```

  A reset also signs out every session. The account survives deploys and restores like any row.

## Rebuilding from nothing

If the host is lost:

1. `npx cdk deploy WayfinderHost` (after `cdk destroy WayfinderHost` if it is broken beyond
   repair). For a host that still works, follow [Replacing the host](#replacing-the-host) instead.
   The Elastic IP, data volume and backups are in the foundation stack, so DNS, the database and the
   certificates all survive.
2. Run the Deploy workflow for the current `main` SHA.
3. If the data volume itself is lost, the new volume is formatted blank on first boot: deploy,
   then restore the latest backup into `wayfinder` as above.

If the whole account were lost: bootstrap CDK in both regions, deploy all three stacks, set the
`AWS_DEPLOY_ROLE_ARN` variable on the GitHub `production` environment, update the Namecheap
nameservers to the new zone's `NameServers` output, then deploy.

## Credentials

- **People:** IAM user with MFA; the CLI uses `aws login` short-lived sessions. No access keys.
- **GitHub:** OIDC only. The deploy role trusts a token only if its subject is this repository's
  `production` environment, in GitHub's immutable form
  (`repo:gregunderwood@313113/wayfinder@1435180502:environment:production`), so a repository
  recreated under the same name cannot deploy. The environment only accepts `main`.
- **The host:** its instance role can pull from the two ECR repositories, talk to SSM, read the
  three secret parameters, attach the data volume to itself, write and read (not
  delete) backups, and publish to `wayfinder-alerts`. IMDSv2 is required, and the metadata
  service answers the host alone, so a container cannot use the role.
- **The deploy role** can push to and pull from the two ECR repositories, and run
  `AWS-RunShellScript` only on instances tagged `wayfinder:role=web`. It never sees the
  database password: the host reads it.
