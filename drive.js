/* سكربت جوجل الذي يلصقه المالك في حسابه. يعمل كل 5 دقائق:
   يأخذ العقود الموقّعة الجديدة ويحفظها PDF في مجلد درايف. */
const KnfDrive = (() => {
  function script(url, key) {
    return `/* حفظ عقود كنف الموقّعة في جوجل درايف — لا تشارك هذا الكود مع أحد */
const SERVER = ${JSON.stringify(url)};
const KEY = ${JSON.stringify(key)};

// شغّل هذه مرة واحدة فقط
function start() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === "saveContracts") ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger("saveContracts").timeBased().everyMinutes(5).create();
  saveContracts();
}

function saveContracts() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  try {
    const r = call({ action: "next" });
    if (!r.contracts.length) { Logger.log("لا توجد عقود جديدة"); return; }
    const folder = DriveApp.getFolderById(r.folder);
    r.contracts.forEach(function (c) {
      if (!folder.getFilesByName(c.file).hasNext()) {
        const pdf = Utilities.newBlob(c.html, "text/html", "contract.html").getAs("application/pdf").setName(c.file);
        folder.createFile(pdf);
      }
      call({ action: "done", id: c.id, signed_at: c.signed_at });
      Logger.log("تم الحفظ: " + c.file);
    });
  } finally { lock.releaseLock(); }
}

function call(body) {
  const res = UrlFetchApp.fetch(SERVER, {
    method: "post", contentType: "application/json", headers: { "x-archive-key": KEY },
    payload: JSON.stringify(body), muteHttpExceptions: true
  });
  if (res.getResponseCode() === 401) throw new Error("الربط ملغي أو تغيّر. اربط من التطبيق من جديد والصق الكود الجديد.");
  if (res.getResponseCode() !== 200) throw new Error("تعذر الاتصال: " + res.getResponseCode());
  return JSON.parse(res.getContentText());
}
`;
  }
  return { script };
})();
