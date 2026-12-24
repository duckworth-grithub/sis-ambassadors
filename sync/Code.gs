/**
 * Shared storage for the student ambassador page: each state's school statuses and saved links, so they are the same in
 * every browser. A Google Apps Script web app attached to a Google Sheet. Ambassadors never see the Sheet or sign in.
 *
 * What arrives is already encrypted in the browser with a key made from the state's passphrase. The Sheet holds one row per
 * state: state, hash of the access token, revision, time saved, then the encrypted text. It cannot be read from the Sheet;
 * the team reads it by opening the state's page with its passphrase.
 *
 * If a state's passphrase is changed, delete that state's row. The next browser to log in saves its own copy again.
 */
var TAB = "sync", CELL = 45000, MAX = 450000;      // a Sheet cell holds 50,000 characters, so long text is split across cells

function doPost(e) {
  var out;
  try { out = handle(JSON.parse(e.postData.contents)); } catch (err) { out = { error: "bad request" }; }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function doGet() { return ContentService.createTextOutput("ok"); }

function handle(q) {
  if (!/^[a-z]{2}$/.test(q.st) || !/^[0-9a-f]{64}$/.test(q.token) || (q.op !== "get" && q.op !== "put")) return { error: "bad request" };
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

function sha(s) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s).map(function (b) { return ("0" + (b & 255).toString(16)).slice(-2); }).join("");
}
