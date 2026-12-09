# End of Year Awards 2026
Zero dependencies. Needs Node 18+.

## Run locally
    set ADMIN_KEY=pick-a-strong-secret   (Windows cmd;  PowerShell: $env:ADMIN_KEY="...")
    node server.js
Open http://localhost:3000/admin, enter your key, open voting, send each friend their private link.

## Deploy free (Render.com)
1. Put this folder in a GitHub repo. 2. Render > New Web Service > connect repo.
3. Build command: (empty). Start command: `node server.js`.
4. Environment: ADMIN_KEY=your-secret, and add a free-tier "Disk" if available (set DATA_FILE=/data/data.json);
   without a disk, data resets on redeploy/sleep, so avoid redeploying between voting and the ceremony.

## Ceremony
Admin: close voting, type REVEAL THE WINNERS, resolve any ties, then open /ceremony on the big screen.
Space/→ next, ← back, M sound (muted by default), F fullscreen.
