/**
 * Shared storage for the student ambassador page: each state's school statuses and saved links, so they are the same in
 * every browser. A Google Apps Script web app attached to the state's Google Sheet. Ambassadors never see the Sheet or sign in.
 *
 * The "Links" tab is for reading: one row for each tracking link an ambassador makes (when, state, kind of place, label, link).
 * The "sync" tab is not. What arrives there is already encrypted in the browser with a key made from the state's passphrase. The Sheet holds one row per
 * state: state, hash of the access token, revision, time saved, then the encrypted text. It cannot be read there;
 * the team reads it by opening the state's page with its passphrase.
 *
 * If a state's passphrase is changed, delete that state's row. The next browser to log in saves its own copy again.
 */
var LINKS = "Links", BASE = "https://screensinschools.org/?utm_source=";
var TAB = "sync", CELL = 45000, MAX = 450000;      // a Sheet cell holds 50,000 characters, so long text is split across cells

function doPost(e) {
  var out;
  try { out = handle(JSON.parse(e.postData.contents)); } catch (err) { out = { error: "bad request" }; }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function doGet() { return ContentService.createTextOutput("ok"); }

function handle(q) {
  if (!/^[a-z]{2}$/.test(q.st) || !/^[0-9a-f]{64}$/.test(q.token) || ["get", "put", "log"].indexOf(q.op) < 0) return { error: "bad request" };
  if (q.op === "put" && (typeof q.data !== "string" || !/^[A-Za-z0-9+\/=.]+$/.test(q.data) || q.data.length > MAX)) return { error: "bad request" };
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) return { error: "busy" };
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet(), sh = ss.getSheetByName(TAB) || ss.insertSheet(TAB);
    var rows = sh.getLastRow() ? sh.getDataRange().getValues() : [], i = -1;
    for (var k = 0; k < rows.length; k++) if (rows[k][0] === q.st) i = k;
    var hash = "h" + sha(q.token), row = i < 0 ? null : rows[i];
    if (row && row[1] !== hash) return { error: "denied" };
    var rev = row ? Number(row[2]) : 0, data = row ? row.slice(4).join("") : "";
    if (q.op === "log") {
      if (!row) sh.getRange(sh.getLastRow() + 1, 1, 1, 4).setValues([[q.st, hash, 0, new Date().toISOString()]]);
      return logLinks(ss, q.st, q.links);
    }
    if (q.op === "get") return { rev: rev, data: data };
    if (q.rev !== rev) return { conflict: true, rev: rev, data: data };      // another browser saved first: it merges and tries again
    var cells = [q.st, hash, rev + 1, new Date().toISOString()];
    for (var c = 0; c < q.data.length; c += CELL) cells.push("'" + q.data.slice(c, c + CELL));   // the apostrophe keeps it plain text
    var at = i < 0 ? sh.getLastRow() + 1 : i + 1;
    if (i >= 0) sh.getRange(at, 1, 1, sh.getLastColumn()).clearContent();
    sh.getRange(at, 1, 1, cells.length).setValues([cells]);
    SpreadsheetApp.flush();
    return { rev: rev + 1 };
  } finally { lock.releaseLock(); }
}

function logLinks(ss, st, links) {
  var sh = ss.getSheetByName(LINKS);
  if (!sh) { sh = ss.insertSheet(LINKS); sh.getRange(1, 1, 1, 5).setValues([["Made", "State", "Where", "Label", "Link"]]); }
  var have = {}, last = sh.getLastRow(), add = [];
  sh.getDataRange().getValues().forEach(function (r) { have[r[4]] = 1; });
  (Array.isArray(links) ? links : []).slice(0, 200).forEach(function (x) {
    var url = String(x.url || "");
    if (url.indexOf(BASE + st + "-ambassador") !== 0 || url.length > 300 || have[url] || last + add.length > 5000) return;
    have[url] = 1;
    add.push([new Date(), st.toUpperCase(), "'" + String(x.place || "").slice(0, 40), "'" + String(x.label || "").slice(0, 40), "'" + url]);   // the apostrophe stops a label from running as a formula
  });
  if (add.length) sh.getRange(last + 1, 1, add.length, 5).setValues(add);
  return { added: add.length };
}

function sha(s) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s).map(function (b) { return ("0" + (b & 255).toString(16)).slice(-2); }).join("");
}
