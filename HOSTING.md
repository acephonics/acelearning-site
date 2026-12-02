# acelearning.net: where it lives and how to edit it

**Live site:** https://acelearning.net (www.acelearning.net goes to the same page)

## Where it is hosted
- **Hosting:** GitHub Pages, free, on the GitHub account `acephonics`.
  - Repository: https://github.com/acephonics/acelearning-site (public)
  - Settings: repository → Settings → Pages (custom domain `acelearning.net`, Enforce HTTPS on)
- **Domain:** registered at Squarespace. In Squarespace → Domains → acelearning.net → DNS → Custom records:
  - A `@` → 185.199.108.153, 185.199.109.153, 185.199.110.153, 185.199.111.153
  - CNAME `www` → acephonics.github.io
  - The "Squarespace Domain Connect" and "Email Security" presets were left as they were.
- **HTTPS:** on (free GitHub certificate, renewed automatically; Enforce HTTPS is on). If it ever shows "not secure" after a DNS change, remove and re-add the custom domain in Settings → Pages.

## How to edit
The website is the folder `D:\Ace English\acelearning\`:
- `index.html` holds all the text, layout and styles (a single page)
- `assets/` holds the pictures, made by `D:\Ace English\acelearning_src\make_assets.py`
- `CNAME` must stay, and must contain `acelearning.net`

**Easiest:** ask Claude to "change X on acelearning.net". It edits `index.html` and publishes the change.

**By yourself:**
1. Change a word directly on GitHub: open the repository → `index.html` → pencil icon → "Commit changes". The site updates in about 1 minute.
2. From this computer, in PowerShell:

```powershell
cd "D:\Ace English\acelearning"; git pull; git add -A; git commit -m "Update homepage"; git push
```

## Notes
- The three program panels link to acephonics.com, aceela.com and ace-skills.com.
- The Ace Skills logo picture was made from the lettering on ace-skills.com (`acelearning_src/wordmark.html`). If that logo changes, remake the picture.
- The contact button emails info@acephonics.com.
- Everything in this folder is public on GitHub. Never put private files here.
