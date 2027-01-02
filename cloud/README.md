# Nerdium Cloud

One small machine on Google Cloud that holds the website, `cloud.` and `dashboard.`.

## Set it up

1. Open [Cloud Shell](https://shell.cloud.google.com/?project=djp723) with the Google account that owns the project.
2. Paste this and press Enter:

   ```
   curl -fsSL https://raw.githubusercontent.com/dpatel7-dev/nerdium/main/cloud/gcloud.sh | bash
   ```

3. It lists what it will make and what that may cost. Type `y`.
4. After about three minutes it shows the addresses and an **admin key**. The key is shown once: keep it in your password manager.

## Look after it

Open `dashboard.` and press **Manage**. From there you can see how it's doing, give it a domain, switch on "Continue with Google", close it to new people, and update it. It also
updates itself from GitHub every ten minutes, and the machine installs its own security fixes.

## Turn it off

```
gcloud --project djp723 compute instances delete nerdium --zone us-central1-a
gcloud --project djp723 compute addresses delete nerdium --region us-central1
gcloud --project djp723 compute firewall-rules delete nerdium-web
```

Deleting the machine deletes everybody's synced boxes with it.

## What's in here

| | |
| --- | --- |
| `gcloud.sh` | makes the machine. Runs in Cloud Shell |
| `setup.sh`, `keeper.sh`, `caddy.py` | run on the machine: set it up, keep it current, and write the web server's settings |
| `server.py` | the cloud itself. Python, SQLite, and nothing else |
| `dashboard/` | the page for people, and for whoever runs it |
| `address.txt` | where Nerdium looks for the cloud |

It has not been looked over by a security professional, and it makes no backups. What's on people's computers is the real copy.
