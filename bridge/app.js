"use strict";

const rules = BridgeRules;
const data = BridgeData;
const $ = (selector, scope = document) => scope.querySelector(selector);
const page = $("#page");
const dialog = $("#resource-dialog");
// 不依賴 <form method="dialog">：部分嵌入環境（沙箱 iframe）會擋下表單送出，造成 × 無法關閉。
$(".dialog-close").addEventListener("click", event => { event.preventDefault(); dialog.close(); });
dialog.addEventListener("click", event => { if (event.target === dialog) dialog.close(); });
const collectionKey = "bridge-collection-v1";
const legacyPlanKey = "bridge-plan-v2";
const legacyBookmarkKey = "bridge-demo-saved-v1";
const progress = { considering: "先了解", preparing: "準備資料", filed: "已送件", pending: "待補件", complete: "已完成", stopped: "暫停追蹤" };
const reminderKinds = { file: "申請", supplement: "補件", renewal: "續辦" };
const types = { urgent: "急難", tuition: "學費", living: "生活與住宿", scholarship: "獎助學金", welfare: "福利身分" };
const resourceStates = { ready: "可以先查看", verify: "先問承辦", later: "需要身分證明", closed: "這期已截止", future: "尚未開始", outside: "其他適用範圍" };
const awardLabels = { dated: "本期有截止日", rolling: "隨時受理", future: "已公告・尚未開始", confirm: "本期收件請確認" };
const awardGroups = { "award-live": "獎助學金｜本期有期限或隨時受理", "award-evidence": "獎助學金｜接受其他清寒或急難佐證" };
const evidenceStates = { unknown: "還沒確認，也還沒拿到資料", reported: "只有我自己的說明，沒有文件", document: "手邊有文件或紀錄可以佐證", verified: "承辦或機關已經確認過" };
const counties = [["chiayi", "嘉義縣"], ["other", "其他縣市（含嘉義市）"], ["unknown", "不確定"]];
const schools = [["ccu", "國立中正大學"], ["other", "其他學校／目前未在學"]];
const ages = [["minor", "未滿 18 歲"], ["young", "18 至 25 歲"], ["adult", "26 歲或以上"]];
const situations = [["none", "暫無／先略過"], ...Object.entries(data.cases).map(([key, item]) => [key, item.label])];
const resourceIndex = new Map(data.resources.map(item => [item.id, item]));
const helpPaths = {
  living: {
    label: "吃飯、住宿或生活費",
    title: "先問今天能接到的生活協助",
    text: "打給 1957，說你目前人在哪個縣市、哪一件事最急，請他們協助找當地可以先聯絡的窗口。",
    opener: "您好，我目前最急的是吃飯、住宿或生活費。想先確認今天可以聯絡哪個窗口，以及還沒備齊文件時可以先做什麼。",
  },
  school: {
    label: "學費或學校補件快到期",
    title: "先找學校的收件窗口",
    text: "有繳費單或補件通知時，找上面寫的承辦窗口。手邊沒有通知，可先找學務處或生活輔導組，問這一期能先做什麼。",
    opener: "您好，我遇到學費或補件期限的困難，手上的資料還不齊。想請問由哪個窗口受理、需在何時先做哪一步，以及能否先諮詢急難助學。",
  },
  notice: {
    label: "補件或審查通知要回覆",
    title: "先找通知上列的承辦機關",
    text: "通知上的承辦窗口能解釋這次要補什麼、回覆期限及後續程序。如果快到期限，可以先聯絡窗口，再繼續整理資料。",
    opener: "您好，我收到福利申請的通知，有部分資料一時準備不到。請問這次要在何時回覆、目前可以先交哪些資料，以及可以請誰協助補齊？",
  },
  family: {
    label: "福利身分或家人資料卡住",
    title: "先問戶籍地公所的社會福利窗口",
    text: "可以只說有一份家庭資料目前無法取得，請承辦說明是否可先諮詢、由機關查調，或安排社工協助。若聯絡家人有安全顧慮，可以直接說不方便聯絡。",
    opener: "您好，我想諮詢福利申請，但有家庭資料無法取得。請問我能先說明哪些事、是否有其他可接受的資料，以及可以請誰協助？",
  },
};
const esc = input => String(input ?? "").replace(/[&<>"']/g, char => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[char]);
const equal = (a, b) => a === b ? " selected" : "";
const emptyProfile = () => ({
  year: rules.currentYear(), county: "", school: "", age: "", status: "unknown", need: "all",
  household: "", count: "", income: "", assets: "", property: "", residence: "", days: "", situation: "", expiry: "",
});
const emptyEvidence = () => ({ caseId: "", entries: {}, note: "", draft: "", step: "work", cases: {}, intake: "", suggestions: null, proof: null });

function readLocal(key) {
  try {
    return JSON.parse(localStorage.getItem(key) || "null");
  } catch {
    return null;
  }
}

function writeLocal(key, value) {
  try {
    if (value == null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

const newTask = () => ({ progress: "considering", date: "", kind: "file" });
const collection = readLocal(collectionKey);
const hasCollection = collection?.items && typeof collection.items === "object" && !Array.isArray(collection.items);
const savedTasks = hasCollection ? collection.items : readLocal(legacyPlanKey);
const savedBookmarks = hasCollection ? null : readLocal(legacyBookmarkKey);
let keepPlan = hasCollection ? collection.keepPlan === true : Boolean(savedTasks && typeof savedTasks === "object" && !Array.isArray(savedTasks));
let tracked = {};
for (const [id, task] of Object.entries(savedTasks ?? {})) {
  if (!resourceIndex.has(id)) continue;
  tracked[id] = keepPlan && task && Object.hasOwn(progress, task.progress) ? {
    progress: task.progress,
    date: rules.validDate(task.date) ? task.date : "",
    kind: Object.hasOwn(reminderKinds, task.kind) ? task.kind : "file",
  } : newTask();
}
for (const id of Array.isArray(savedBookmarks) ? savedBookmarks : []) {
  if (resourceIndex.has(id)) tracked[id] ??= newTask();
}
let profile = emptyProfile();
let evidence = emptyEvidence();
let followups = BridgeFollowup.create({ read: readLocal, write: writeLocal });
let followupJump = "";
let checkStep = 0;
let campusInput = null;
let activeRoute = "home";
let search = { term: "", type: "all", group: "all" };
let onScreen = "";

// 兩段式確認：取代 window.confirm（在嵌入或沙箱環境會被擋下而失效）。
function armed(button, label) {
  if (button.dataset.armed) return true;
  const previousText = button.textContent;
  const previousName = button.getAttribute("aria-label");
  const armedAt = String(performance.now());
  button.dataset.armed = armedAt;
  button.textContent = label;
  button.setAttribute("aria-label", label);
  announce(label);
  setTimeout(() => {
    if (!button.isConnected || button.dataset.armed !== armedAt) return;
    if ($("#announcer").textContent === label) announce("");
    delete button.dataset.armed;
    button.textContent = previousText;
    if (previousName === null) button.removeAttribute("aria-label");
    else button.setAttribute("aria-label", previousName);
  }, 5000);
  return false;
}

function phoneAction(tel) {
  return '<a class="button primary" href="tel:' + tel + '">撥打 ' + tel + '</a>';
}

function announce(text) {
  $("#announcer").textContent = text;
}

function persistPlan() {
  const items = keepPlan ? tracked : Object.fromEntries(Object.keys(tracked).map(id => [id, null]));
  if (!writeLocal(collectionKey, { keepPlan, items })) return false;
  const clearedPlan = writeLocal(legacyPlanKey, null);
  const clearedBookmarks = writeLocal(legacyBookmarkKey, null);
  return clearedPlan && clearedBookmarks;
}

function updateChrome() {
  const count = Object.keys(tracked).length + followups.count();
  $("#plan-count").textContent = count;
  $("#plan-count").hidden = !count;
  for (const link of document.querySelectorAll("[data-nav]")) {
    if (link.dataset.nav === activeRoute) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
}

function link(url, label, classes = "") {
  return '<a class="' + classes + '" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + esc(label) +
    '<span class="visually-hidden">（另開視窗）</span></a>';
}

function options(entries, selected, placeholder = "") {
  const items = Array.isArray(entries) ? entries : Object.entries(entries);
  return (placeholder ? '<option value="">' + esc(placeholder) + '</option>' : "") +
    items.map(([value, label]) => '<option value="' + esc(value) + '"' + equal(value, selected) + '>' + esc(label) + '</option>').join("");
}

function heading(title, description = "") {
  return '<div class="page-heading"><h1 id="page-title" tabindex="-1">' + esc(title) + '</h1>' +
    (description ? '<p>' + esc(description) + '</p>' : "") + '</div>';
}

function notice(text, tone = "") {
  return '<div class="bridge-notice ' + tone + '">' + text + '</div>';
}

function routeTo(route, focus = true) {
  if (location.hash === "#" + route) {
    render(focus);
  } else {
    location.hash = route;
  }
}

function focusHeading() {
  const h = $("#page-title");
  if (!h) return;
  h.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

function field(label, id, contents, hint = "") {
  return '<div class="control"><label for="' + id + '">' + label + '</label>' +
    (hint ? '<p id="' + id + '-hint" class="field-hint">' + hint + '</p>' : "") + contents + '</div>';
}

function profileSelect(label, key, entries, hint = "", placeholder = "先略過") {
  const id = "profile-" + key;
  return field(label, id, '<select id="' + id + '" name="' + key + '"' + (hint ? ' aria-describedby="' + id + '-hint"' : "") + '>' +
    options(entries, profile[key], placeholder) + '</select>', hint);
}

function amountField(label, key, hint, source = profile, type = "money") {
  const id = "amount-" + key;
  const pattern = type === "people" ? '[1-9][0-9]?' : '[0-9]{1,12}';
  const title = type === "people" ? "請填 1 到 99 人的整數，或留空" : "請填不含逗號的非負整數，或留空";
  return field(label, id, '<input id="' + id + '" name="' + key + '" value="' + esc(source[key]) +
    '" type="text" inputmode="numeric" autocomplete="off" pattern="' + pattern + '" title="' + title +
    '" aria-describedby="' + id + '-hint">', hint);
}

function homeView() {
  return '<section class="welcome" aria-labelledby="page-title">' +
    '<div class="welcome-main"><span class="context-chip">免填姓名・可以跳過問題</span>' +
    '<h1 id="page-title" tabindex="-1">生活遇到困難，<br>先找今天能做的事。</h1>' +
    '<p>在等福利身分、拿不到家人的文件，或只是急著繳費，都可以從這裡開始。先找得到的幫助，再慢慢補齊資料。</p>' +
    '<p class="quiet-help">Bridge 是經濟弱勢大學生的福利申請與舉證協作平台，協助整理資料與下一步，不核發證明，也不替機關做資格認定。</p>' +
    '<div class="actions"><a class="button primary" href="#today">先找今天的幫助</a><a class="button secondary" href="#evidence">開始舉證協作</a></div></div>' +
    '<div class="urgent-card"><img src="./campus.webp" width="1250" height="833" alt=""><div class="urgent-copy">' +
    '<h2>這幾天就需要幫忙？</h2><p>食物、租金、生活費或突發變故，可以先找急難資源和真人。</p>' +
    '<div class="actions"><button type="button" class="button primary" data-command="urgent">先看急難資源</button><a class="button text" href="#help">找真人一起處理</a></div></div></div></section>' +
    '<section aria-labelledby="start-title" class="entry-section"><div class="section-heading"><h2 id="start-title">從你卡住的地方開始</h2>' +
    '<p>每一步都可以獨立使用。</p></div><div class="entry-grid">' +
    '<article class="entry"><span class="entry-icon rose" aria-hidden="true">＋</span><h3>我還沒有福利身分</h3><p>看嘉義縣低收入戶、中低收入戶的門檻。資料不齊也能先看。</p><a href="#check" class="button text">開始身分預檢</a></article>' +
    '<article class="entry"><span class="entry-icon amber" aria-hidden="true">☷</span><h3>我拿不到需要的證明</h3><p>把哪些事還待確認、手邊有什麼，以及可以問的問題整理給承辦人。</p><a href="#evidence" class="button text">整理證明和缺件</a></article>' +
    '<article class="entry"><span class="entry-icon sage" aria-hidden="true">✓</span><h3>我想先找助學或生活資源</h3><p>查哪些項目可以先問，哪些要等證明。把想跟進的項目加到路徑。</p><a href="#resources" class="button text">瀏覽助學資源</a><a href="#scholarships" class="button text">看獎助學金</a></article>' +
    '</div></section>';
}

function checkContext() {
  const years = Object.keys(rules.yearly).map(year => [year, "民國 " + year + " 年"]);
  if (!Object.hasOwn(rules.yearly, profile.year)) years.push([profile.year, "民國 " + profile.year + " 年（待公告）"]);
  return '<div class="field-grid">' +
    profileSelect("戶籍在哪裡？", "county", counties, "看戶籍地。就學地在嘉義縣，也可能需要向其他縣市申請。") +
    profileSelect("你目前的福利身分", "status", rules.statuses, "我們用這個答案安排資源順序。", "") +
    profileSelect("你就讀哪所學校？", "school", schools, "選了學校，結果頁會多一個該校助學金條件可對照。") +
    profileSelect("你的年齡區間", "age", ages, "未滿 18 歲時，如果不方便自行聯絡，可以請學校或可信任的人一起處理。") +
    profileSelect("要查看哪個年度？", "year", years, "門檻每年公告不同，預設是目前可用的年度。", "") +
    '</div>';
}

const checkAmountTerms = [
  { key: "count", name: "應列入計算的人數", hint: "還沒確認可以先留空。",
    explanation: "要把收入和財產一起合計的家人人數，通常包含你自己。要算哪些人以戶籍地公所認定為準。" },
  { key: "income", name: "全戶一年所得", unit: "（元）", hint: "填估計全年總額。請用阿拉伯數字。",
    explanation: "要列計的所有人，過去一年的薪資、打工、利息等收入加總。可以問公所採計哪一年。不確定可先填大約數字或留空。" },
  { key: "assets", name: "全戶動產", unit: "（元）", hint: "例如存款和投資的總額。",
    explanation: "例如銀行存款、股票和基金。實際金額由機關查調後認定。" },
  { key: "property", name: "全戶不動產", unit: "（元）", hint: "請依機關採認的土地與房屋價值。",
    explanation: "土地和房屋。請依機關採認的價值，若不確定可先留空。" },
];
const checkHouseholdNote = "是這次申請時要合計收入與財產的人，通常包含你自己。實際名單由公所認定，不確定可以先選「不確定」。";

function checkTerm(name, explanation) {
  return '<span class="check-term">' + esc(name) + '<span class="check-hover-note" aria-hidden="true">' + esc(explanation) + '</span></span>';
}

function checkMoney() {
  const warning = profile.county !== "chiayi"
    ? notice("目前的數字門檻只適用嘉義縣。你可以直接跳過這一步。", "muted-notice") : "";
  return warning + profileSelect("要一起列入計算的家人，已經向公所或承辦確認過了嗎？", "household", [["checked", "已確認過，名單就是這些人"], ["uncertain", "還不確定哪些人要列入（之後再問）"]],
    "請依公所認定的家庭應計算人口填寫。學校助學的家戶定義可能不同。") +
    '<details class="check-glossary"><summary>看人數、所得和財產的意思</summary><dl>' +
    checkAmountTerms.map(({ name, explanation }) => '<dt>' + esc(name) + '</dt><dd>' + esc(explanation) + '</dd>').join("") +
    '</dl></details>' +
    '<p class="quiet-help check-hover-guide">滑鼠移到有虛線底線的名詞，可查看白話說明。</p>' +
    '<div class="field-grid">' +
    checkAmountTerms.map(({ key, name, unit = "", hint, explanation }) => amountField(checkTerm(name, explanation) + unit, key, hint)).join("") +
    '</div>';
}

function checkOther() {
  const household = checkTerm("這一戶要列計的人", checkHouseholdNote);
  return '<details class="check-glossary"><summary>哪些人要一起計算？</summary>' +
    '<p>' + esc(checkHouseholdNote) + '</p></details>' +
    '<div class="field-grid">' +
    profileSelect(household + "，目前都住在戶籍所在的縣市嗎？", "residence", [["same", "都住在戶籍所在的縣市"], ["different", "有人住在其他縣市"], ["unknown", "不確定"]]) +
    profileSelect("最近一年，" + household + "都有在國內住超過 183 天嗎？", "days", [["yes", "都有住超過 183 天"], ["no", "有人沒住滿（例如長期在國外）"], ["unknown", "不確定"]]) +
    '</div>' +
    profileSelect("有什麼情況需要承辦人協助？", "situation", situations,
      "例如沒有受到家人扶養、聯絡不到家人、收入突然變少或申請未通過。");
}

function checkView() {
  if (checkStep === 3) return resultsView();
  const titles = ["先說一點你的情況", "知道的數字再填", "還有哪些需要確認？"];
  const stepContent = [checkContext, checkMoney, checkOther][checkStep]();
  return '<div class="narrow"><p class="step-info">福利身分預檢・第 ' + (checkStep + 1) + ' 步，共 3 步</p>' +
    heading(titles[checkStep], "可略過不確定的答案。評估資料只留在這次開啟的頁面。") +
    '<form class="panel form-panel" data-form="check">' + stepContent + '<div class="actions form-actions">' +
    '<button class="button primary" type="submit">' + (checkStep === 2 ? "看預檢結果" : "下一步") + '</button>' +
    (checkStep ? '<button class="button text" type="button" data-command="check-back">上一步</button>' : '') +
    '<button class="button text" type="button" data-command="check-skip">跳過這一步</button></div></form>' +
    '<p class="quiet-help">不想自己查？<a href="#help">找公所或真人一起看</a>。</p></div>';
}

const signalLabels = { inside: "在門檻內", over: "高於這項門檻", unknown: "資料不足", check: "請校方確認例外" };
const money = number => number.toLocaleString("zh-TW", { maximumFractionDigits: 2 });
function resultLine(signal, description, labels = signalLabels) {
  return '<span class="result-signal ' + signal + '">' + labels[signal] + '</span><span class="sub">' + description + '</span>';
}

function resultsView() {
  const result = rules.precheck(profile);
  const resultBody = result ? '<div class="thresholds">' + result.rows.map(row =>
    '<article class="threshold"><h3>' + row.label + '</h3><p class="threshold-value">' +
    (row.estimate == null ? "待補資料" : "~ " + money(row.estimate) + " " + row.suffix) + '</p><dl>' +
    '<div><dt>低收入戶</dt><dd>' + resultLine(row.low.signal, "門檻 " + money(row.low.limit) + " " + row.suffix) + '</dd></div>' +
    '<div><dt>中低收入戶</dt><dd>' + resultLine(row.mid.signal, "門檻 " + money(row.mid.limit) + " " + row.suffix) + '</dd></div></dl></article>').join("") +
    '</div><p class="quiet-help">' + link(result.edition.source, "衛福部 " + profile.year + " 年度公告") + '　' + link(rules.law, "社會救助法第 4、4-1、5 條") + '</p>' : '';
  const missing = result?.review.length ? '<ul>' + result.review.map(item => '<li>' + item + '</li>').join("") + '</ul>' : '';
  const exceptional = profile.situation && profile.situation !== "none" ? notice(
    "特殊情形與家戶列計請由承辦確認。即使某項比門檻高，也可以先整理真實情況、詢問個案評估，或同時找其他資源。", "amber-notice") : '';
  return heading("身分預檢結果", "你的數字可用來和公告門檻對照。實際列計、例外和資格由戶籍地主管機關確認。") +
    '<section class="panel"><div class="section-heading"><h2>' + (result ? "嘉義縣 " + profile.year + " 年度門檻對照" : "目前沒有適用的數字預檢") + '</h2></div>' +
    (result ? resultBody + (missing ? '<h3 class="small-title">接下來要確認的事</h3>' + missing : '') :
      '<p>這版支援嘉義縣 115、116 年度。戶籍或年度不同時，可以先查官方窗口，或直接看不必先取得身分的資源。</p><p class="quiet-help">' + link(data.contacts.health, "衛福部低收入戶與中低收入戶說明") + '</p>') +
    exceptional + '<div class="actions"><a class="button primary" href="#plan">看現在能做的事</a><a class="button secondary" href="#evidence">整理特殊情形與缺件</a>' +
    '<button class="button text" type="button" data-command="check-edit">修改答案</button></div></section>' + campusCheckView();
}

function campusCheckView() {
  if (profile.school === "other") return "";
  const c = campusInput ?? { level: "", income: "", interest: "", property: "", grade: "", exempt: "" };
  const grade = field("前一學期平均成績", "campus-grade", '<input id="campus-grade" name="grade" type="number" min="0" max="100" step="any" value="' + esc(c.grade) + '">');
  const academicLabels = { ...signalLabels, inside: "符合這項數字條件", over: "未符合這項數字條件" };
  const chosen = campusInput ? '<dl class="compact-results">' + rules.campusCheck(c).map(([label, state, limit]) =>
    '<div><dt>' + label + '</dt><dd>' + resultLine(state, limit, academicLabels) + '</dd></div>').join("") + '</dl>' : '';
  return '<section class="panel"><details' + (campusInput ? " open" : "") + '><summary>另外看中正大學不利處境助學金條件</summary>' +
    '<p class="quiet-help">使用學校的家戶列計方式。這裡示範 115 學年度規則，該期已截止，請核對下一期官方公告與學籍限制。</p>' +
    '<form data-form="campus"><div class="field-grid">' +
    field("學制", "campus-level", '<select id="campus-level" name="level">' + options([["bachelor", "學士班"], ["graduate", "碩、博士班"]], c.level, "先略過") + '</select>') +
    amountField("校方列計一年所得（元）", "income", "依校方認定的家戶，毋須沿用前一份資料。", c).replaceAll("amount-income", "campus-income") +
    amountField("校方列計利息所得（元）", "interest", "可留空。", c) +
    amountField("校方列計不動產（元）", "property", "可留空。", c).replaceAll("amount-property", "campus-property") +
    grade + field("首學期新生／轉學生等例外", "campus-exempt", '<select id="campus-exempt" name="exempt">' + options([["yes", "可能適用，請校方確認"], ["no", "沒有或不確定"]], c.exempt, "先略過") + '</select>') +
    '</div><div class="actions"><button class="button secondary" type="submit">對照校方數字</button>' +
    link(data.contacts.yearAid, "115 學年度公告", "button text") + '</div></form>' + chosen + '</details></section>';
}

function evidenceCase() {
  return data.cases[evidence.caseId];
}

function evidenceMap() {
  return data.evidence[evidenceCase()?.type] ?? [];
}

function evidenceIntake() {
  const suggestions = evidence.suggestions;
  return '<details class="intake"' + (suggestions ? " open" : "") + '><summary>也可以先用自己的話找方向</summary>' +
    field("想先說哪件事？", "intake-note", '<textarea id="intake-note" aria-describedby="intake-note-hint" rows="2" maxlength="400" placeholder="例如：我沒有收到生活費，也聯絡不到家人。">' +
      esc(evidence.intake) + '</textarea>', "示範時用虛構描述即可。字詞提示只在本機運作，由你決定是否採用。") +
    '<button type="button" class="button secondary" data-command="intake">找可能的整理方向</button>' +
    (suggestions ? (suggestions.length
      ? '<p class="quiet-help">可以從其中一項開始。如果說明欄還是空白，原文會放進去供你修改。</p><div class="actions">' +
        suggestions.map(id => '<button type="button" class="button text" data-intake-case="' + id + '">' + data.cases[id].label + '</button>').join("") + '</div>'
      : '<p class="quiet-help">還沒有找到明確方向。可以從上方選一項，或直接找真人協助。</p>') : "") +
    '</details>';
}

function evidenceView() {
  if (!evidence.caseId && Object.hasOwn(data.cases, profile.situation)) evidence.caseId = profile.situation;
  const selected = evidenceCase();
  if (evidence.step === "review" && selected) return evidenceReviewView();
  const caseMarkup = '<div class="panel"><div class="section-heading"><h2>哪個情況最接近你？</h2><p>選一個先整理。你可以隨時改選其他情況。</p></div>' +
    '<div class="case-grid" role="group" aria-label="選擇你遇到的狀況">' + Object.entries(data.cases).map(([key, value]) =>
      '<button type="button" class="case-choice" data-case="' + key + '" aria-pressed="' + (evidence.caseId === key) + '">' + value.label + '</button>').join("") +
    '</div>' + evidenceIntake() + '</div>';
  if (!selected) return heading("證明拿不到，也能先整理。", "記下你知道的事，以及希望承辦人幫你確認的項目。") + caseMarkup +
    '<p class="quiet-help">也可以直接<a href="#help">找真人協助</a>。</p>';
  const lawText = selected.type === "family" ? notice(
    "《社會救助法》第 5 條第 3 項第 9 款涉及未履行扶養義務、因此生活陷困與主管機關訪視評估。失聯、離異或親屬有財產本身不會自動排除家戶計算。若聯絡不安全，可直接請社工或收件窗口協助。<br>" +
    link(rules.law, "法條原文") + '　' + link(rules.chiayiRule, "嘉義縣處理原則修正動態"), "amber-notice") :
    '<p class="quiet-help">' + link(selected.type === "denied" ? data.contacts.legal : rules.law, selected.type === "denied" ? "法律扶助基金會嘉義分會" : "社會救助法") + '</p>';
  return heading("證明拿不到，也能先整理。", "記下你知道的事，以及希望承辦人幫你確認的項目。") + caseMarkup +
    '<section class="panel"><div class="section-heading"><h2 id="evidence-heading" tabindex="-1">對照你有的資料</h2>' +
    '<p>下列是整理方向。可以只選自述或待確認，文件由受理窗口決定如何使用。</p></div>' + lawText +
    '<div class="evidence-list">' + evidenceMap().map(row => {
      const selectedState = evidence.entries[row.id] || "unknown";
      return '<article class="evidence-item"><h3>' + row.rule + '</h3><p>' + row.fact + '</p>' +
        '<dl><div><dt>可以先記下</dt><dd>' + row.examples + '</dd></div><div><dt>下一步要問</dt><dd>' + row.ask + '</dd></div></dl>' +
        field("你目前有哪些資訊？", "evidence-" + row.id, '<select id="evidence-' + row.id + '" data-evidence="' + row.id + '" aria-describedby="evidence-' + row.id + '-hint">' +
          options(evidenceStates, selectedState) + '</select>', "選最接近你現在狀況的一項。佐證是能支持你說法的文件或紀錄（例如戶籍資料、匯款紀錄、通知單），不一定是正式證明。") + '</article>';
    }).join("") + '</div><div class="field-block">' +
    field("想補充的事實（選填）", "evidence-note", '<textarea id="evidence-note" rows="3" maxlength="600" placeholder="例如：從去年開始，我自己負擔生活費。">' +
      esc(evidence.note) + '</textarea>', "可寫自己能確認的情況。示範時請用虛構資料，避免填真實姓名、地址、身分證字號或他人資料。") +
    '</div><div class="actions"><button class="button primary" type="button" data-command="make-draft">產生說明草稿</button>' +
    '<a class="button text" href="#help">先問真人</a></div></section>';
}

function makeDraft() {
  const selected = evidenceCase();
  const rows = evidenceMap().map(row => "・" + row.rule + "｜" + evidenceStates[evidence.entries[row.id] || "unknown"]);
  const text = [
    "Bridge｜福利與助學諮詢摘要", "",
    "想詢問的情況：" + selected.label,
    ...(evidence.note.trim() ? ["我的說明：" + evidence.note.trim()] : []),
    "", "目前資料（由我自行選填）", ...rows, "", "想請承辦確認：" + selected.question,
    "", "這份草稿由本人確認後自行分享。資格、資料可否使用及後續程序由受理單位說明。",
  ];
  evidence.draft = text.join("\n");
  evidence.step = "review";
  render(true);
}

function evidenceReviewView() {
  return '<div class="narrow">' + heading("先確認要分享的內容", "下面是可以修改的諮詢草稿。確認後由你自行交給承辦或社工。") +
    '<section class="panel">' + field("諮詢摘要", "draft", '<textarea id="draft" rows="15" maxlength="3500">' +
    esc(evidence.draft) + '</textarea>') + '<div class="actions form-actions">' +
    '<button class="button primary" type="button" data-command="download-draft">下載文字檔</button>' +
    '<button class="button secondary" type="button" data-command="copy-draft">複製摘要</button>' +
    '<button class="button text" type="button" data-command="edit-evidence">修改證明整理</button></div>' +
    '<p id="draft-status" class="inline-status" role="status"></p><div class="actions"><a class="button text" href="#help">查看承辦窗口</a><a class="button text" href="#plan">回到我的路徑</a></div></section></div>';
}

function resourceState(item) {
  return rules.access(item, profile);
}

function resourceLabel(item, status = resourceState(item)) {
  const stage = rules.scholarshipStage(item, profile);
  if (awardLabels[stage]) return awardLabels[stage];
  if (item.dateScope === "campus" && status === "closed") return "校內收件已截止";
  return item.channel && status === "ready" ? "可詢問的窗口" : resourceStates[status];
}

function collectionButtonLabel(collected, name) {
  return collected ? "已收藏 " + name + "，按下可移除" : "加入收藏 " + name;
}

function resourceCard(item) {
  const status = resourceState(item);
  const dateLabel = item.dateScope === "campus" ? "校內 " : "";
  const collected = Object.hasOwn(tracked, item.id);
  return '<article class="aid-card"><div class="aid-card-head"><span>' + types[item.type] + '</span><span class="state-chip ' +
    status + '">' + resourceLabel(item, status) + '</span></div>' +
    '<h3>' + item.name + '</h3><p>' + item.description + '</p><p class="byline">' + item.source +
    (item.close ? '・' + dateLabel + item.close.replaceAll("-", "/") + " 截止" : '') + '</p>' +
    (item.campusClose && profile.school !== "other" ? '<p class="byline">中正校內用印至 ' + item.campusClose.replaceAll("-", "/") + '</p>' : '') +
    '<div class="aid-card-actions"><button class="button text" type="button" data-detail="' + item.id + '" aria-label="查看 ' + item.name +
    '">查看條件</button><button class="button secondary collection-button" type="button" data-collection="' + item.id +
    '" data-collected="' + collected + '" aria-label="' + esc(collectionButtonLabel(collected, item.name)) + '">' +
    (collected ? "已收藏" : "加入收藏") + '</button></div></article>';
}

function browseItems() {
  const q = search.term.toLowerCase().trim();
  const now = rules.today();
  const matchesGroup = item => {
    if (search.group === "all") return true;
    if (search.group === "saved") return Object.hasOwn(tracked, item.id);
    if (search.group === "award-live") return ["dated", "rolling"].includes(rules.scholarshipStage(item, profile, now));
    if (search.group === "award-evidence") return item.type === "scholarship" && item.alternateEvidence && rules.access(item, profile, now) !== "outside";
    return rules.access(item, profile, now) === search.group;
  };
  const list = data.resources.filter(item =>
    (search.type === "all" || item.type === search.type) &&
    matchesGroup(item) &&
    (!q || [item.name, item.description, item.source, item.applyVia, item.dateLabel, types[item.type]].some(text => text?.toLowerCase().includes(q))));
  return search.type === "scholarship" || Object.hasOwn(awardGroups, search.group) ? list.sort((a, b) => rules.compareScholarships(a, b, profile, now)) :
    list.sort((a, b) => rules.priority(a, profile, now) - rules.priority(b, profile, now));
}

function renderBrowse() {
  const visible = browseItems();
  $("#resource-tally").textContent = "找到 " + visible.length + " 項";
  $("#aid-results").innerHTML = visible.length ? visible.map(resourceCard).join("") :
    '<div class="panel empty"><h3>沒有找到這類資源</h3><p>可換個關鍵字、清除篩選，或請真人一起找。</p><button class="button text" type="button" data-command="reset-search">清除篩選</button></div>';
}

function resourcesView() {
  return heading("找福利與助學資源", "看官方條件、文件與期限。仍可瀏覽已截止的公告，掌握下次該問的事。") +
    '<section class="panel browse-controls"><div class="field-grid three">' +
    field("搜尋資源", "resource-search", '<input id="resource-search" type="search" value="' + esc(search.term) + '" placeholder="例如：急難、房租、學費">') +
    field("資源類別", "resource-type", '<select id="resource-type">' + options({ all: "全部類別", ...types }, search.type) + '</select>') +
    field("顯示範圍", "resource-group", '<select id="resource-group">' + options({ all: "全部資源", ...awardGroups, ready: "可以先查看", later: "需要身分證明", closed: "已截止公告", saved: "我的收藏" }, search.group) + '</select>') +
    '</div><p id="resource-tally" class="quiet-help" role="status"></p></section><div id="aid-results" class="aid-grid"></div>';
}

function quickChoices() {
  return '<form class="path-settings" data-form="path"><div class="field-grid three">' +
    profileSelect("目前的福利身分", "status", rules.statuses, "", "") +
    profileSelect("最想處理的事", "need", rules.needs, "", "") +
    profileSelect("目前學校", "school", schools, "", "先略過") +
    '</div><details><summary>戶籍和證明有效期限（選填）</summary><div class="field-grid">' +
    profileSelect("戶籍地", "county", counties, "", "先略過") +
    field("證明到期日", "profile-expiry", '<input id="profile-expiry" type="date" name="expiry" value="' + esc(profile.expiry) +
      '">', "可依證明上記載的日期。這個日期只留在目前頁面，另可下載續辦提醒。") +
    '</div></details><button class="button primary" type="submit">更新資源路徑</button></form>';
}

function recommendations(statuses, count) {
  const list = data.resources.filter(item => statuses.includes(resourceState(item)));
  if (profile.need === "scholarship") {
    const awards = list.filter(item => item.type === "scholarship");
    if (awards.length) return awards.sort((a, b) => rules.compareScholarships(a, b, profile)).slice(0, count);
  }
  return list.sort((a, b) => rules.priority(a, profile) - rules.priority(b, profile)).slice(0, count);
}

function planView() {
  const expired = profile.expiry && profile.expiry < rules.today();
  const now = recommendations(["ready", "verify"], 3);
  const later = recommendations(["later"], 3);
  const have = ["low", "mid"].includes(profile.status);
  const pathText = profile.status === "denied" ? "即使這次審查未通過，還是可以先看不需該證明的資源。" :
    profile.status === "waiting" ? "等審查時，可以先問下面的方案，再同步準備需要的文件。" :
    have && !expired ? "已把你的身分納入排序。以手上證明的有效日和各方案當期條件為準。" :
    "可以先看下面的資源，再決定要不要做福利身分預檢。";
  const current = '<section class="route-section"><div class="section-heading"><p class="route-label">現在</p><h2>可先查看的資源</h2><p>' + pathText + '</p></div>' +
    '<div class="aid-grid">' + now.map(resourceCard).join("") + '</div><div class="actions">' +
    '<a href="#resources" class="button text">看全部資源</a><a href="#help" class="button text">找人協助</a></div></section>';
  const support = '<section class="path-next"><div><p class="route-label">同步</p><h2>身分或文件還在處理</h2>' +
    '<p>可先查門檻或整理缺件。已送件的話，向原受理窗口確認進度和是否需要補件。</p></div>' +
    '<div class="actions"><a class="button secondary" href="#check">查身分門檻</a><a class="button secondary" href="#evidence">整理缺件</a></div></section>';
  const future = later.length ? '<section class="route-section"><div class="section-heading"><p class="route-label">之後</p><h2>取得有效證明後再看</h2>' +
    '<p>取得、續辦或收到結果後，更新上方的身分，資源就會重新排序。</p></div><div class="aid-grid">' + later.map(resourceCard).join("") +
    '</div></section>' : '<section class="path-next"><div><p class="route-label">之後</p><h2>下次回來時，記得更新身分</h2>' +
    '<p>這樣可以重新檢查資源，或在手上證明即將到期時先安排續辦。</p></div></section>';
  return heading("我的福利與助學路徑", "一起看哪些事可以先做、哪些要補件、哪些要等證明。") +
    BridgeFollowup.view(followups) +
    '<section class="panel">' + quickChoices() + (expired ? notice("填入的證明日期已過。可以先詢問續辦或補發，再核對需要有效證明的項目。", "amber-notice") : "") +
    '</section>' + current + support + future + trackerView();
}

function reminders() {
  const result = followups.reminders();
  const now = rules.today();
  for (const [id, task] of Object.entries(tracked)) {
    if (["complete", "stopped"].includes(task.progress)) continue;
    const item = resourceIndex.get(id);
    const manual = rules.validDate(task.date) ? task.date : "";
    const date = manual || (item.close >= now ? item.close : "");
    if (date) result.push({ id, date, label: (manual ? reminderKinds[task.kind] : "官方收件日期") + "｜" + item.name });
    if (!manual && profile.school === "ccu" && item.campusClose >= now) {
      result.push({ id: id + "-campus", date: item.campusClose, label: "校內用印日期｜" + item.name });
    }
  }
  if (rules.validDate(profile.expiry)) result.push({ id: "certificate-renewal", date: profile.expiry, label: "續辦確認｜福利身分證明" });
  return result.sort((a, b) => a.date.localeCompare(b.date));
}

function trackerView() {
  const tasks = Object.entries(tracked);
  const conflicts = rules.matchingConflicts(tracked, data.conflicts);
  const alertItems = reminders().filter(event => rules.dayGap(event.date) <= 7);
  return '<section class="tracker" id="tracker"><div class="section-heading"><h2>收藏與申請進度</h2>' +
    '<p>在這裡查看收藏的資源、記下申請進度，或把日期加進個人行事曆。</p></div>' +
    (conflicts.length ? notice('<strong>這些項目有擇一或重複請領限制</strong><ul>' + conflicts.map(item =>
      '<li><strong>' + item.title + '</strong>。' + item.explanation + ' ' + link(item.source, "官方說明") + '</li>').join("") + '</ul>', 'amber-notice') : '') +
    (alertItems.length ? notice('<strong>日期提醒</strong><ul>' + alertItems.map(event => {
      const gap = rules.dayGap(event.date);
      return '<li>' + (gap < 0 ? "日期已過，請查是否能補辦" : gap === 0 ? "今天" : gap + " 天後") + '・' + event.date + '・' + event.label + '</li>';
    }).join("") + '</ul>') : '') +
    (tasks.length ? tasks.map(([id, task]) => {
      const item = resourceIndex.get(id);
      const date = esc(task.date);
      return '<article class="task panel"><div class="task-head"><h3>' + item.name + '</h3>' +
        '<button type="button" class="button text" data-collection="' + id + '" aria-label="移除收藏 ' + esc(item.name) + '">移除收藏</button></div>' +
        '<form data-form="task" data-id="' + id + '"><div class="field-grid three">' +
        field("目前進度", "task-progress-" + id, '<select id="task-progress-' + id + '" name="progress">' + options(progress, task.progress) + '</select>') +
        field("日期用途", "task-kind-" + id, '<select id="task-kind-' + id + '" name="kind">' + options(reminderKinds, task.kind) + '</select>') +
        field("我記下的日期", "task-date-" + id, '<input type="date" id="task-date-' + id + '" name="date" value="' + date + '">') +
        '</div><div class="actions form-actions"><button class="button secondary" type="submit">更新進度</button>' +
        '<button class="button text" type="button" data-detail="' + id + '">查看文件與官方期限</button></div></form></article>';
    }).join("") : '<div class="panel empty">從資源卡片點「加入收藏」，就可在這裡追蹤申請。</div>') +
    '<div class="panel tracker-controls"><label class="check-line"><input type="checkbox" id="keep-plan"' + (keepPlan ? " checked" : "") +
    '>在這台裝置保留追蹤進度和日期</label><p class="quiet-help">共用裝置建議保持未勾選。預檢數字與說明草稿永遠只留在目前頁面。' +
    '</p><div class="actions"><button class="button secondary" type="button" data-command="calendar"' +
    (reminders().length ? "" : " disabled") + '>下載行事曆提醒</button><a class="button text" href="#privacy">資料與隱私</a></div>' +
    '<p class="quiet-help">匯入 .ics 檔後由你的行事曆依設定提醒。頁面關閉時，Bridge 不會另外通知。</p></div></section>';
}

function helpView() {
  const lines = [
    ["1957 福利諮詢", "如果不確定先問誰，或生活突然發生困難，可先問衛福部的免費專線。每日 08:00–22:00。", data.contacts.welfare, "1957"],
    ["戶籍地公所／社會福利服務中心", "低收入戶、中低收入戶、家庭列計、查調或訪視問題，可以從戶籍地公所或社福窗口問起。", data.contacts.county, ""],
    ["國立中正大學生活事務組", "學費、住宿、校內急難、申請期限和補件，可先問學校承辦人。其他學校可聯絡自己的學務處。", data.contacts.school, ""],
    ["法律扶助基金會嘉義分會", "收到核定通知、不了解程序或有扶養相關的法律疑問，可自己決定是否尋求法扶協助。", data.contacts.legal, ""],
  ];
  return heading("找真人一起處理", "你可以直接聯絡，不必先完成預檢或提供摘要。") +
    '<div class="help-grid">' + lines.map(([title, desc, url, tel]) =>
      '<article class="panel contact"><h2>' + title + '</h2><p>' + desc + '</p><div class="actions">' +
      (tel ? phoneAction(tel) : '') +
      link(url, "查看官方窗口", "button secondary") + '</div></article>').join("") + '</div>';
}

function todayView() {
  const selected = onScreen.slice("today-".length);
  const choice = Object.hasOwn(helpPaths, selected) ? helpPaths[selected] : null;
  const topics = Object.entries(helpPaths).map(([id, item]) => '<a class="today-choice" href="#today-' + id + '"' +
    (id === selected ? ' aria-current="page"' : '') + '>' + item.label + '</a>').join("");
  const phone = phoneAction("1957");
  const nationwide = link(data.contacts.welfare, "1957 官方說明與線上入口", "button secondary");
  const hours = '<p class="quiet-help">臺灣免費福利諮詢，每日 08:00–22:00。可以請服務人員幫你找受理窗口。</p>';
  const schoolLink = link(data.contacts.school, "查看中正大學生活事務組", "button secondary");
  const schoolNote = profile.school === "ccu" ? schoolLink : '<details class="today-school"><summary>如果你在中正大學就讀</summary>' + schoolLink + '</details>';
  let directions = "";
  if (selected === "living") directions = '<div class="actions">' + phone + nationwide + '</div>' + hours +
    '<p class="quiet-help">若不在專線服務時段，可以先' + link(data.contacts.county, "查所在地社福中心") + '，核對窗口與開放時間。</p>';
  if (selected === "school") directions = '<p class="quiet-help">如果離截止很近，可先問怎麼聯絡承辦、哪些資料要先提供。</p>' + schoolNote;
  if (selected === "family") directions = '<div class="actions">' + link(data.contacts.county, "找各地社福中心", "button secondary") + '</div>';
  const current = choice ? '<section class="panel today-answer" aria-labelledby="today-answer"><h2 id="today-answer">' + choice.title + '</h2><p>' + choice.text + '</p>' +
    directions + '<div class="today-opener"><h3><label for="today-opener">可以這樣開口</label></h3><textarea id="today-opener" rows="4" readonly>' +
    esc(choice.opener) + '</textarea><button class="button text" type="button" data-command="copy-opener">複製開口範例</button><span id="today-copy-status" role="status"></span></div></section>' : "";
  const alternatives = selected === "living" ? '' : '<section class="panel today-human"><h2>不確定先找誰？</h2>' + hours +
    '<div class="actions">' + phone + nationwide + '</div></section>';
  const proofRoute = selected === "notice" ? "#evidence-notice" : "#evidence";
  return heading(choice?.label ?? "先找今天的幫助", choice ? "先聯絡能處理這件事的窗口。" : "可以直接找真人。你也可以選一件最急的事，看從哪裡問起。") +
    '<div class="today-layout"><div class="today-steps">' + current + alternatives + '</div>' +
    '<nav class="today-topics" aria-label="你現在最急的事"><h2>哪一件事最急？</h2>' + topics + '</nav></div>' +
    '<div class="actions today-continue"><a class="button text" href="' + proofRoute + '">回到舉證協作</a>' +
    '<a class="button text" href="#help">其他人工窗口</a></div>';
}

function privacyView() {
  return '<div class="narrow">' + heading("資料與隱私", "在共用裝置上，可以隨時清除這次資料。") +
    '<section class="panel"><ul class="privacy-list">' +
    '<li>預檢數字、家庭情況、證明效期和說明草稿只留在目前頁面的記憶體，重新整理或關閉頁面就會清除。</li>' +
    '<li>收藏會記在此瀏覽器。只有勾選「在這台裝置保留」才會記住資源追蹤進度與日期。</li>' +
    '<li>求助追蹤的名稱、承辦回覆、下一步和期限，需逐筆勾選才會留在這台裝置。舉證對話和草稿留在本次頁面。</li>' +
    '<li>匯出的文字或行事曆由你管理。請確認內容或檔名後，再決定誰可以看到。</li>' +
    '<li>請用虛構案例。網站引導在瀏覽器處理文字。下載本機 AI 版並啟用時，每輪送出文字交給此裝置上的 Ollama 整理。</li>' +
    '<li>正式認定與送件請洽受理單位。</li></ul>' +
    '<button class="button secondary" type="button" data-command="clear">清除這次資料與收藏</button><p id="privacy-status" class="inline-status" role="status"></p></section></div>';
}

function proofView() {
  const initialCase = onScreen === "evidence-notice" ? "denied" : evidence.caseId || profile.situation;
  evidence.proof ??= BridgeProof.create(initialCase);
  return BridgeProof.view(evidence.proof, { law: rules.law.replace("/LawAll.aspx", "/LawSingle.aspx") + "&flno=5", chiayi: rules.chiayiRule });
}

const views = { home: homeView, check: checkView, evidence: proofView, "evidence-form": evidenceView, resources: resourcesView, plan: planView, help: helpView, today: todayView, privacy: privacyView };
const aliases = { query: "check", referral: "evidence", "evidence-notice": "evidence", saved: "resources", scholarships: "resources", ...Object.fromEntries(Object.keys(helpPaths).map(key => ["today-" + key, "today"])) };

function render(focus = false) {
  const hash = location.hash.slice(1);
  if (hash === "saved" && onScreen !== "saved") search.group = "saved";
  if (hash === "scholarships" && onScreen !== "scholarships") search = { term: "", type: "scholarship", group: "all" };
  activeRoute = Object.hasOwn(aliases, hash) ? aliases[hash] : Object.hasOwn(views, hash) ? hash : "home";
  onScreen = hash;
  updateChrome();
  page.innerHTML = views[activeRoute]();
  if (activeRoute === "resources") renderBrowse();
  if (focus) focusHeading();
  if (activeRoute === "plan" && followupJump) {
    document.getElementById(followupJump)?.focus();
    followupJump = "";
  }
}

BridgeProof.connect({
  state: () => activeRoute === "evidence" ? evidence.proof : null,
  detachFollowup: () => followups.detach(evidence),
  ready: () => activeRoute === "evidence" && render(),
  refresh: (state, id) => {
    if (activeRoute !== "evidence" || evidence.proof !== state) return;
    render();
    const thread = $(".proof-thread");
    if (thread) thread.scrollTop = thread.scrollHeight;
    if (id) $("#" + id)?.focus();
  },
  download: value => download("Bridge-舉證諮詢草稿.txt", value, "text/plain;charset=utf-8", true),
});

function updateProfile(form) {
  for (const [key, value] of new FormData(form)) {
    if (Object.hasOwn(profile, key)) profile[key] = value;
  }
  if (profile.status === "denied" && !profile.situation) profile.situation = "denied";
}

function openDetails(id) {
  const item = resourceIndex.get(id);
  const relevant = data.conflicts.filter(rule => rule.ids.includes(id));
  $("#dialog-body").innerHTML = '<p class="route-label">' + types[item.type] + '・' + item.source + '</p>' +
    '<h2 id="dialog-title">' + item.name + '</h2><p>' + item.description + '</p><h3>可先準備</h3><p>' + item.documents + '</p>' +
    '<h3>日期與前置條件</h3><p>' + (item.close ? (item.open ? item.open + " 至 " : "") + item.close + "・" + item.dateLabel :
      item.deadlineHint || "請看當期公告或直接詢問受理單位。") + '</p>' +
    (item.close && item.deadlineHint ? '<p>' + item.deadlineHint + '</p>' : '') + '<p>' + resourceLabel(item) + '</p>' +
    (item.applyVia ? '<h3>怎麼送件</h3><p>' + item.applyVia + '</p>' : '') +
    (relevant.length ? '<h3>搭配其他補助</h3><ul>' + relevant.map(rule => '<li>' + rule.explanation + ' ' + link(rule.source, "官方說明") + '</li>').join("") + '</ul>' : "") +
    '<div class="actions form-actions">' + link(item.url, item.channel ? "開啟官方窗口" : "開啟官方公告", "button primary") +
    (item.dateSource ? link(item.dateSource, "查看簡章或當期日期", "button text") : "") +
    '</div><p class="quiet-help">資料核對：' + (item.checkedOn || "2026-12-08") + '。申請前請查看最新公告。</p>';
  dialog.showModal();
}

function scrollTracker() {
  $("#tracker").scrollIntoView({ block: "start" });
}

function toggleCollection(id, button) {
  const item = resourceIndex.get(id);
  const removing = Object.hasOwn(tracked, id);
  const hasProgress = removing && (tracked[id].date || tracked[id].progress !== "considering");
  if (removing && !armed(button, hasProgress ? "確認移除收藏與進度" : "確認移除收藏")) return;

  const fromTracker = Boolean(button.closest("#tracker"));
  if (removing) delete tracked[id];
  else tracked[id] = newTask();
  const persisted = persistPlan();
  updateChrome();
  if (activeRoute === "plan") $("#tracker").outerHTML = trackerView();
  for (const target of document.querySelectorAll('.collection-button[data-collection="' + id + '"]')) {
    target.dataset.collected = String(!removing);
    target.removeAttribute("data-armed");
    target.textContent = removing ? "加入收藏" : "已收藏";
    target.setAttribute("aria-label", collectionButtonLabel(!removing, item.name));
  }
  if (fromTracker) {
    scrollTracker();
    ($("#tracker [data-collection]") || $("#keep-plan")).focus({ preventScroll: true });
  } else if (activeRoute === "resources" && search.group === "saved" && removing) {
    renderBrowse();
    ($("#aid-results [data-collection]") || $("#resource-group")).focus();
  } else button.focus({ preventScroll: true });
  announce((removing ? "已移除收藏 " + item.name + "。" : "已加入收藏 " + item.name + "。可在我的路徑更新進度。") +
    (persisted ? "" : "這次變更只留在目前頁面。"));
}

function download(name, content, type, bom = false) {
  const url = URL.createObjectURL(new Blob(bom ? ["\uFEFF", content] : [content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

async function copyTextField(fieldId, statusId) {
  const draft = $(fieldId);
  const status = $(statusId);
  try {
    await navigator.clipboard.writeText(draft.value);
    status.textContent = "已複製。";
  } catch {
    draft.focus();
    draft.select();
    status.textContent = "已選取文字，可以用瀏覽器的複製功能。";
  }
}

function clearAll() {
  const storedFollowups = followups.clear();
  keepPlan = false;
  profile = emptyProfile();
  evidence = emptyEvidence();
  tracked = {};
  const storedPlan = persistPlan();
  search = { term: "", type: "all", group: "all" };
  campusInput = null;
  checkStep = 0;
  render();
  $("#privacy-status").textContent = storedPlan && storedFollowups ? "已清除這次資料與收藏。" : "已清除本次頁面資料，無法存取此瀏覽器的本機儲存。";
  $('[data-command="clear"]').focus();
}

const commands = {
  urgent() {
    profile.need = "urgent";
    search = { term: "", type: "urgent", group: "all" };
    routeTo("resources");
  },
  "check-skip"() {
    checkStep = Math.min(3, checkStep + 1);
    render(true);
  },
  "check-back"() {
    updateProfile($('[data-form="check"]'));
    checkStep = Math.max(0, checkStep - 1);
    render(true);
  },
  "check-edit"() { checkStep = 0; render(true); },
  "make-draft": makeDraft,
  intake() {
    evidence.suggestions = rules.evidenceSuggestions(evidence.intake);
    render();
    $('[data-command="intake"]').focus({ preventScroll: true });
    announce(evidence.suggestions.length ? "找到 " + evidence.suggestions.length + " 個可選的整理方向。" : "還沒有找到明確方向。");
  },
  "edit-evidence"() { evidence.step = "work"; render(true); },
  "download-draft"() { download("Bridge-諮詢摘要.txt", evidence.draft, "text/plain;charset=utf-8", true); announce("已開始下載摘要。"); },
  "copy-draft": () => copyTextField("#draft", "#draft-status"),
  "copy-opener": () => copyTextField("#today-opener", "#today-copy-status"),
  "follow-proof"() {
    const proof = evidence.proof;
    if (!proof?.draft) return;
    const impact = proof.rows.impact;
    const school = profile.need === "tuition" || [...(impact?.claims ?? []), ...(impact?.docs ?? [])].some(line => /學費|學雜費/.test(line));
    const topic = proof.flow === "denied" ? "notice" : school ? "school" : proof.flow === "change" ? "living" : "family";
    const id = followups.start({ origin: evidence, topic });
    followupJump = followups.editing?.id === id ? "follow-reply" : "follow-" + id;
    routeTo("plan");
  },
  "reset-search"() { search = { term: "", type: "all", group: "all" }; render(); $("#resource-search").focus(); },
  calendar() { download("Bridge-申請提醒.ics", rules.calendar(reminders()), "text/calendar;charset=utf-8"); announce("已開始下載行事曆提醒。"); },
  clear: clearAll,
};

function actOnFollowup(button) {
  const { follow, id } = button.dataset;
  if (follow === "proof") {
    const connected = followups.link(id);
    if (!connected) return;
    evidence = connected;
    routeTo("evidence");
    return;
  }
  if (follow === "start") followups.start();
  else if (follow === "edit") followups.edit(id);
  else if (follow === "cancel") followups.cancel();
  else if (follow === "remove") {
    if (!armed(button, "再按一次確認移除")) return;
    followups.remove(id);
    announce("已移除這筆追蹤。");
  }
  followupJump = followups.editing ? "follow-reply" : "followups-title";
  render();
}

document.addEventListener("keydown", event => {
  if (event.key !== "Escape") return;
  const term = $(".form-panel label:hover > .check-term");
  if (term) term.dataset.noteDismissed = "true";
});

document.addEventListener("pointerout", event => {
  const label = event.target.closest?.(".form-panel label");
  const term = label?.querySelector(".check-term[data-note-dismissed]");
  if (term && !label.contains(event.relatedTarget)) delete term.dataset.noteDismissed;
});

document.addEventListener("click", event => {
  if (event.target.closest(".skip-link")) {
    event.preventDefault();
    $("#main").focus();
    return;
  }
  const button = event.target.closest("button");
  if (!button) return;
  const { command, detail, collection } = button.dataset;
  if (command && Object.hasOwn(commands, command)) void commands[command]();
  else if (button.dataset.follow) actOnFollowup(button);
  else if (detail) openDetails(detail);
  else if (collection) toggleCollection(collection, button);
  else if (button.dataset.case || button.dataset.intakeCase) {
    const next = button.dataset.case || button.dataset.intakeCase;
    if (next !== evidence.caseId) {
      if (evidence.caseId) evidence.cases[evidence.caseId] = {
        entries: evidence.entries, note: evidence.note, draft: evidence.draft,
      };
      const prior = evidence.cases[next];
      evidence.entries = prior?.entries ?? {};
      evidence.note = prior?.note ?? "";
      evidence.draft = prior?.draft ?? "";
      evidence.caseId = next;
      profile.situation = next;
    }
    if (button.dataset.intakeCase && !evidence.note) evidence.note = evidence.intake.trim();
    render();
    const nextHeading = $("#evidence-heading");
    nextHeading.focus({ preventScroll: true });
    nextHeading.scrollIntoView({ block: "start" });
  }
});

document.addEventListener("input", event => {
  const input = event.target;
  if (input.id === "resource-search") { search.term = input.value; renderBrowse(); }
  if (input.id === "evidence-note") evidence.note = input.value;
  if (input.id === "intake-note") evidence.intake = input.value;
  if (input.id === "draft") evidence.draft = input.value;
});

document.addEventListener("change", event => {
  const input = event.target;
  if (input.id === "resource-type") {
    search.type = input.value;
    if (Object.hasOwn(awardGroups, search.group) && !["all", "scholarship"].includes(search.type)) {
      search.group = "all";
      $("#resource-group").value = "all";
    }
    renderBrowse();
  }
  if (input.id === "resource-group") {
    search.group = input.value;
    if (Object.hasOwn(awardGroups, search.group)) {
      search.type = "scholarship";
      $("#resource-type").value = search.type;
    }
    renderBrowse();
  }
  if (input.dataset.evidence) evidence.entries[input.dataset.evidence] = input.value;
  if (input.id === "keep-plan") {
    keepPlan = input.checked;
    const success = persistPlan();
    announce(success ? (keepPlan ? "已在這台裝置保留追蹤進度。" : "已移除這台裝置保存的進度。") : "無法存取這個瀏覽器的本機儲存。");
  }
});

document.addEventListener("submit", event => {
  const form = event.target;
  const key = form.dataset.form;
  if (!key) return;
  event.preventDefault();
  if (key === "check") {
    updateProfile(form);
    checkStep += 1;
    render(true);
  } else if (key === "campus") {
    campusInput = Object.fromEntries(new FormData(form));
    render();
    $(".compact-results").scrollIntoView({ block: "nearest" });
    announce("已更新校內助學條件對照。");
  } else if (key === "path") {
    updateProfile(form);
    render(true);
    announce("已更新現在和取得證明後的資源。");
  } else if (key === "followup") {
    const id = form.dataset.id;
    const data = new FormData(form);
    followups.save({ ...Object.fromEntries(data), id, done: data.has("done"), keep: data.has("keep") });
    followupJump = "follow-" + id;
    render();
    announce(followups.message);
  } else if (key === "task") {
    const id = form.dataset.id;
    const task = Object.fromEntries(new FormData(form));
    tracked[id] = { ...task, date: rules.validDate(task.date) ? task.date : "" };
    persistPlan();
    $("#tracker").outerHTML = trackerView();
    $('[data-id="' + id + '"] [type="submit"]').focus({ preventScroll: true });
    announce("已更新 " + resourceIndex.get(id).name + " 的追蹤進度。");
  }
});

window.addEventListener("hashchange", () => render(true));
render(Boolean(location.hash));
