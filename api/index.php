<?php
declare(strict_types=1);
/**
 * eVoteX API: PHP 8 + SQLite. Real accounts, sessions, encrypted ballots, hash-linked ledger.
 * Config via environment: EVX_OTP=1 (email OTP via mail()), EVX_KEY (64 hex chars; auto-generated if unset).
 */
if (PHP_SAPI !== 'cli') session_set_cookie_params(['httponly' => true, 'samesite' => 'Strict', 'secure' => !empty($_SERVER['HTTPS'])]);
if (PHP_SAPI !== 'cli') { session_start(); header('Content-Type: application/json; charset=utf-8'); header('X-Content-Type-Options: nosniff'); header('Cache-Control: no-store'); }
const DATA = __DIR__ . '/../data';

function out($d, int $c = 200): never { http_response_code($c); echo json_encode($d); exit; }
function fail(string $m, int $c = 400): never { out(['error' => $m], $c); }
function secret(): string {
    if ($k = getenv('EVX_KEY')) return $k;
    $f = DATA . '/secret.key';
    if (!is_dir(DATA)) mkdir(DATA, 0750, true);
    if (!file_exists($f)) { file_put_contents($f, bin2hex(random_bytes(32))); chmod($f, 0600); }
    return trim(file_get_contents($f));
}
function db(): PDO {
    static $p = null; if ($p) return $p;
    if (!is_dir(DATA)) mkdir(DATA, 0750, true);
    $p = new PDO('sqlite:' . DATA . '/evotex.sqlite', null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]);
    $p->exec("PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT, nid_hash TEXT UNIQUE NOT NULL, pw TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'voter', created INTEGER);
    CREATE TABLE IF NOT EXISTS elections(id INTEGER PRIMARY KEY, title TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'draft', live INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS candidates(id INTEGER PRIMARY KEY, election_id INTEGER NOT NULL REFERENCES elections(id), name TEXT NOT NULL, party TEXT);
    CREATE TABLE IF NOT EXISTS voted(election_id INTEGER NOT NULL, user_id INTEGER NOT NULL, PRIMARY KEY(election_id, user_id));
    CREATE TABLE IF NOT EXISTS blocks(election_id INTEGER NOT NULL, idx INTEGER NOT NULL, ts INTEGER NOT NULL, prev TEXT NOT NULL, tracking TEXT, cipher TEXT, iv TEXT, hash TEXT NOT NULL, PRIMARY KEY(election_id, idx));
    CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY, ts INTEGER, actor TEXT, action TEXT, detail TEXT);
    CREATE TABLE IF NOT EXISTS otp(user_id INTEGER PRIMARY KEY, code TEXT, exp INTEGER);");
    return $p;
}
function audit(string $actor, string $action, string $detail = ''): void { db()->prepare('INSERT INTO audit(ts,actor,action,detail) VALUES(?,?,?,?)')->execute([time(), $actor, $action, $detail]); }
function nidHash(string $id): string { return hash_hmac('sha256', $id, secret()); }
function bhash(array $b): string { return hash('sha256', $b['election_id'] . '|' . $b['idx'] . '|' . $b['ts'] . '|' . $b['prev'] . '|' . $b['tracking'] . '|' . $b['cipher'] . '|' . $b['iv']); }
function me(): ?array { if (empty($_SESSION['uid'])) return null; $s = db()->prepare('SELECT id,name,role FROM users WHERE id=?'); $s->execute([$_SESSION['uid']]); return $s->fetch() ?: null; }
function needUser(): array { return me() ?? fail('Please log in.', 401); }
function needAdmin(): array { $u = needUser(); if ($u['role'] !== 'admin') fail('Admins only.', 403); return $u; }
function csrf(): void { $t = $_SERVER['HTTP_X_CSRF'] ?? ''; if (!$t || !hash_equals($_SESSION['csrf'] ?? '', $t)) fail('Bad CSRF token.', 403); }
function encVote(string $plain, int $eid): array {
    $iv = random_bytes(12);
    $ct = openssl_encrypt($plain, 'aes-256-gcm', hex2bin(secret()), OPENSSL_RAW_DATA, $iv, $tag, (string)$eid);
    return [base64_encode($ct . $tag), base64_encode($iv)];
}
function decVote(array $b): ?string {
    $raw = base64_decode($b['cipher']);
    $p = openssl_decrypt(substr($raw, 0, -16), 'aes-256-gcm', hex2bin(secret()), OPENSSL_RAW_DATA, base64_decode($b['iv']), substr($raw, -16), (string)$b['election_id']);
    return $p === false ? null : $p;
}
function election(int $id): array { $s = db()->prepare('SELECT * FROM elections WHERE id=?'); $s->execute([$id]); return $s->fetch() ?: fail('Election not found.', 404); }
function verifyChain(int $eid): array {
    $bad = []; $prev = str_repeat('0', 64);
    $s = db()->prepare('SELECT * FROM blocks WHERE election_id=? ORDER BY idx'); $s->execute([$eid]);
    foreach ($s as $b) { if ($b['hash'] !== bhash($b) || $b['prev'] !== $prev) $bad[] = (int)$b['idx']; $prev = $b['hash']; }
    return $bad;
}

if (defined('EVX_LIB')) return;
if (!isset($_SESSION['csrf'])) $_SESSION['csrf'] = bin2hex(random_bytes(16));
$a = $_GET['action'] ?? '';
$in = json_decode(file_get_contents('php://input') ?: '[]', true) ?: [];
if ($_SERVER['REQUEST_METHOD'] === 'POST' && !in_array($a, ['register', 'login'], true)) csrf();
$pdo = db();

switch ($a) {
case 'me': out(['user' => me(), 'csrf' => $_SESSION['csrf']]);

case 'register': {
    $name = trim((string)($in['name'] ?? '')); $id = (string)($in['national_id'] ?? ''); $pw = (string)($in['password'] ?? ''); $em = trim((string)($in['email'] ?? ''));
    if (mb_strlen($name) < 3 || !preg_match('/^\d{7,8}$/', $id)) fail('Enter your full name and a valid National ID.', 422);
    if (strlen($pw) < 8) fail('Password must be at least 8 characters.', 422);
    if ($em !== '' && !filter_var($em, FILTER_VALIDATE_EMAIL)) fail('Invalid email.', 422);
    $roll = DATA . '/voter_roll.txt'; // optional official register: one National ID per line
    if (file_exists($roll) && !in_array($id, array_map('trim', file($roll)), true)) fail('This National ID is not on the voter roll.', 403);
    try { $pdo->prepare('INSERT INTO users(name,email,nid_hash,pw,created) VALUES(?,?,?,?,?)')->execute([$name, $em, nidHash($id), password_hash($pw, PASSWORD_DEFAULT), time()]); }
    catch (PDOException) { fail('This National ID is already registered.', 409); }
    audit('system', 'register', substr(nidHash($id), 0, 12)); out(['ok' => true]);
}
case 'login': {
    $h = nidHash((string)($in['national_id'] ?? ''));
    $f = $pdo->prepare("SELECT COUNT(*) FROM audit WHERE action='login_fail' AND actor=? AND ts>?"); $f->execute([substr($h, 0, 12), time() - 900]);
    if ((int)$f->fetchColumn() >= 5) fail('Too many failed attempts. Try again in 15 minutes.', 429);
    $s = $pdo->prepare('SELECT * FROM users WHERE nid_hash=?'); $s->execute([$h]); $u = $s->fetch();
    if (!$u || !password_verify((string)($in['password'] ?? ''), $u['pw'])) { audit(substr($h, 0, 12), 'login_fail'); fail('Invalid National ID or password.', 401); }
    session_regenerate_id(true); $_SESSION['csrf'] = bin2hex(random_bytes(16));
    if (getenv('EVX_OTP') === '1' && $u['email']) {
        $c = (string)random_int(100000, 999999);
        $pdo->prepare('REPLACE INTO otp(user_id,code,exp) VALUES(?,?,?)')->execute([$u['id'], password_hash($c, PASSWORD_DEFAULT), time() + 300]);
        @mail($u['email'], 'eVoteX one-time code', "Your eVoteX code is $c. It expires in 5 minutes.");
        $_SESSION['pending'] = $u['id']; out(['otp' => true, 'csrf' => $_SESSION['csrf']]);
    }
    $_SESSION['uid'] = $u['id']; audit((string)$u['id'], 'login'); out(['ok' => true, 'csrf' => $_SESSION['csrf']]);
}
case 'otp': {
    $uid = $_SESSION['pending'] ?? fail('No login in progress.', 400);
    $s = $pdo->prepare('SELECT * FROM otp WHERE user_id=?'); $s->execute([$uid]); $o = $s->fetch();
    if (!$o || $o['exp'] < time() || !password_verify((string)($in['code'] ?? ''), $o['code'])) fail('Invalid or expired code.', 401);
    $pdo->prepare('DELETE FROM otp WHERE user_id=?')->execute([$uid]); unset($_SESSION['pending']); $_SESSION['uid'] = $uid; audit((string)$uid, 'login_otp'); out(['ok' => true]);
}
case 'logout': session_destroy(); out(['ok' => true]);

case 'elections': {
    $u = me(); $rows = $pdo->query('SELECT * FROM elections ORDER BY id DESC')->fetchAll(); $res = [];
    foreach ($rows as $e) {
        if ($e['status'] === 'draft' && (!$u || $u['role'] !== 'admin')) continue;
        $c = $pdo->prepare('SELECT id,name,party FROM candidates WHERE election_id=?'); $c->execute([$e['id']]); $e['candidates'] = $c->fetchAll();
        $t = $pdo->prepare('SELECT COUNT(*) FROM voted WHERE election_id=?'); $t->execute([$e['id']]); $e['turnout'] = (int)$t->fetchColumn();
        $e['has_voted'] = false;
        if ($u) { $v = $pdo->prepare('SELECT 1 FROM voted WHERE election_id=? AND user_id=?'); $v->execute([$e['id'], $u['id']]); $e['has_voted'] = (bool)$v->fetch(); }
        $res[] = $e;
    }
    out(['elections' => $res]);
}
case 'vote': {
    $u = needUser(); $e = election((int)($in['election_id'] ?? 0));
    if ($e['status'] !== 'open') fail('This election is not open for voting.', 403);
    $c = $pdo->prepare('SELECT 1 FROM candidates WHERE id=? AND election_id=?'); $c->execute([(int)($in['candidate_id'] ?? 0), $e['id']]);
    if (!$c->fetch()) fail('Invalid candidate.', 422);
    $pdo->exec('BEGIN IMMEDIATE');
    try {
        try { $pdo->prepare('INSERT INTO voted(election_id,user_id) VALUES(?,?)')->execute([$e['id'], $u['id']]); }
        catch (PDOException) { $pdo->exec('ROLLBACK'); audit((string)$u['id'], 'double_vote_blocked', (string)$e['id']); fail('You have already voted in this election.', 403); }
        $l = $pdo->prepare('SELECT idx,hash FROM blocks WHERE election_id=? ORDER BY idx DESC LIMIT 1'); $l->execute([$e['id']]); $last = $l->fetch();
        [$cipher, $iv] = encVote((string)(int)$in['candidate_id'], $e['id']);
        $b = ['election_id' => $e['id'], 'idx' => $last ? $last['idx'] + 1 : 0, 'ts' => time(), 'prev' => $last ? $last['hash'] : str_repeat('0', 64),
              'tracking' => 'EVX-' . strtoupper(bin2hex(random_bytes(8))), 'cipher' => $cipher, 'iv' => $iv];
        $b['hash'] = bhash($b);
        $pdo->prepare('INSERT INTO blocks VALUES(:election_id,:idx,:ts,:prev,:tracking,:cipher,:iv,:hash)')->execute($b);
        $pdo->exec('COMMIT');
    } catch (Throwable $t) { if ($pdo->inTransaction()) $pdo->exec('ROLLBACK'); throw $t; }
    audit((string)$u['id'], 'voted', (string)$e['id']); out(['ok' => true, 'tracking' => $b['tracking'], 'block' => $b['idx'], 'hash' => $b['hash']]);
}
case 'results': {
    $e = election((int)($_GET['election_id'] ?? 0)); $u = me();
    $t = $pdo->prepare('SELECT COUNT(*) FROM voted WHERE election_id=?'); $t->execute([$e['id']]);
    $r = ['election' => $e['title'], 'status' => $e['status'], 'turnout' => (int)$t->fetchColumn()];
    if ($e['status'] === 'closed' || $e['live'] || ($u && $u['role'] === 'admin' && $e['status'] !== 'draft')) {
        $c = $pdo->prepare('SELECT id,name,party FROM candidates WHERE election_id=?'); $c->execute([$e['id']]); $tally = [];
        foreach ($c as $x) $tally[$x['id']] = ['name' => $x['name'], 'party' => $x['party'], 'votes' => 0];
        $b = $pdo->prepare('SELECT * FROM blocks WHERE election_id=?'); $b->execute([$e['id']]);
        foreach ($b as $blk) { $p = decVote($blk); if ($p !== null && isset($tally[(int)$p])) $tally[(int)$p]['votes']++; }
        $r['tally'] = array_values($tally);
    } else $r['hidden'] = 'Results are published when the election closes.';
    out($r);
}
case 'chain': {
    $eid = (int)($_GET['election_id'] ?? 0); election($eid);
    $s = $pdo->prepare('SELECT idx,ts,prev,tracking,cipher,hash FROM blocks WHERE election_id=? ORDER BY idx'); $s->execute([$eid]);
    $bad = verifyChain($eid); out(['valid' => !$bad, 'invalid' => $bad, 'blocks' => $s->fetchAll()]);
}
case 'verify': {
    $s = $pdo->prepare('SELECT election_id,idx,ts,hash FROM blocks WHERE tracking=?'); $s->execute([strtoupper(trim((string)($_GET['tracking'] ?? '')))]);
    $b = $s->fetch(); $b ? out(['found' => true] + $b) : out(['found' => false], 404);
}
// ---- admin ----
case 'admin_create': { $u = needAdmin(); $t = trim((string)($in['title'] ?? '')); if ($t === '') fail('Title required.', 422);
    $pdo->prepare('INSERT INTO elections(title) VALUES(?)')->execute([$t]); audit((string)$u['id'], 'create_election', $t); out(['ok' => true]); }
case 'admin_candidate': { $u = needAdmin(); $e = election((int)($in['election_id'] ?? 0)); if ($e['status'] !== 'draft') fail('Candidates can only be added while in draft.', 409);
    $n = trim((string)($in['name'] ?? '')); if ($n === '') fail('Name required.', 422);
    $pdo->prepare('INSERT INTO candidates(election_id,name,party) VALUES(?,?,?)')->execute([$e['id'], $n, trim((string)($in['party'] ?? ''))]); audit((string)$u['id'], 'add_candidate', $n); out(['ok' => true]); }
case 'admin_status': { $u = needAdmin(); $e = election((int)($in['election_id'] ?? 0)); $to = (string)($in['status'] ?? '');
    $ok = ($e['status'] === 'draft' && $to === 'open') || ($e['status'] === 'open' && $to === 'closed');
    if (!$ok) fail('Invalid status change (draft → open → closed only).', 409);
    if ($to === 'open') { $c = $pdo->prepare('SELECT COUNT(*) FROM candidates WHERE election_id=?'); $c->execute([$e['id']]); if ((int)$c->fetchColumn() < 2) fail('Add at least two candidates first.', 409); }
    $pdo->prepare('UPDATE elections SET status=? WHERE id=?')->execute([$to, $e['id']]); audit((string)$u['id'], 'status_' . $to, (string)$e['id']); out(['ok' => true]); }
case 'admin_live': { $u = needAdmin(); $e = election((int)($in['election_id'] ?? 0));
    $pdo->prepare('UPDATE elections SET live=? WHERE id=?')->execute([empty($in['live']) ? 0 : 1, $e['id']]); audit((string)$u['id'], 'live_results', (string)$e['id']); out(['ok' => true]); }
case 'admin_audit': { needAdmin(); out(['log' => $pdo->query('SELECT ts,actor,action,detail FROM audit ORDER BY id DESC LIMIT 100')->fetchAll()]); }
default: fail('Unknown action.', 404);
}
