# eVoteX: Blockchain-based Electronic Voting System (Kenya)

A full-stack e-voting web application (PHP 8 + SQLite) with a project website.
**Author:** Desmond Machango · 2026

## What is real
- Voter **accounts**: National ID is stored only as an HMAC hash; passwords use `password_hash` (bcrypt/argon2)
- **Optional email OTP** second factor (`EVX_OTP=1`, uses PHP `mail()`)
- **One vote per voter per election**, enforced by a database constraint inside a transaction
- Ballots **encrypted with AES-256-GCM** and stored in a **SHA-256 hash-linked ledger**; the ledger holds no voter identity
- **Admin console**: create elections, add candidates, open/close, publish live results, audit log
- **Public audit page**: chain integrity check and receipt verification by tracking ID
- Results hidden until the election closes (unless admin publishes live results)
- CSRF protection, login throttling, secure session cookies, prepared statements everywhere
- Optional **voter roll**: put one National ID per line in `data/voter_roll.txt` to restrict registration

## Not included (needs external services or approval)
Real fingerprint/face capture (use WebAuthn or certified hardware), SMS OTP, integration with the national ID database, a distributed blockchain network (e.g. Hyperledger Fabric), and legal/electoral commission approval. **Do not run a binding election with this without an independent security audit.**

## Run locally
Requires PHP 8.1+ with `pdo_sqlite` and `openssl`.
```bash
php setup.php "Your Name" 12345678 "A-Strong-Password"   # creates the first admin
php -S localhost:8000
```
Open http://localhost:8000/portal.html, log in as admin, create an election, add 2+ candidates and open voting. Register voters from another browser.

## Deploy (GitHub Pages cannot run PHP)
- **Any PHP host** (cPanel / shared hosting): upload all files, make sure `data/` is writable, run `setup.php` via the host terminal, or use the Docker route below.
- **Render / Railway / Fly.io**: connect the GitHub repo, choose *Docker* (a `Dockerfile` is included) and mount a persistent disk at `/var/www/html/data`. Set `EVX_KEY` (64 hex chars) as a secret so the encryption key survives redeploys.
- Always serve over **HTTPS**. **Back up `data/`** (database and `secret.key`); losing the key makes votes undecryptable.

## Structure
```
index.html, css/, js/app.js, js/chain.js, js/data.js   Project website + simulator
portal.html, js/portal.js                              Real voting portal (voter, results, audit, admin)
api/index.php                                          REST API
setup.php                                              Create first admin (CLI only)
Dockerfile, .htaccess, data/                           Deployment
```
License: MIT
