(function (root) {
  "use strict";

  const law = "https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=D0050078";
  const chiayiRule = "https://law.moj.gov.tw/News/NewsDetail.aspx?msgid=200281";
  const yearly = {
    115: {
      source: "https://dep.mohw.gov.tw/dosaasw/fp-566-84223-103.html",
      low: [15515, 96000, 3850000],
      mid: [23273, 144000, 5780000],
    },
    116: {
      source: "https://www.mohw.gov.tw/dl-103085-b29a4bb5-240a-4aba-bb46-c12183f082a1.html",
      low: [16298, 105000, 3920000],
      mid: [24447, 157500, 5880000],
    },
  };
  const statuses = {
    none: "目前沒有",
    waiting: "已申請，等審查",
    low: "有低收入戶證明",
    mid: "有中低收入戶證明",
    denied: "這次未通過",
    unknown: "不確定／先略過",
  };
  const needs = { urgent: "急難或基本生活", tuition: "學雜費", living: "生活費與住宿", scholarship: "獎助學金", all: "先看全部" };
  const amounts = [
    { key: "income", label: "每人每月平均所得", suffix: "元／人／月" },
    { key: "assets", label: "平均每人動產", suffix: "元／人" },
    { key: "property", label: "全戶不動產", suffix: "元／戶" },
  ];

  function today(date = new Date()) {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Taipei", year: "numeric", month: "2-digit", day: "2-digit",
    }).formatToParts(date);
    return ["year", "month", "day"].map(type => parts.find(part => part.type === type).value).join("-");
  }

  function currentYear() {
    return String(Number(today().slice(0, 4)) - 1911);
  }

  function value(input) {
    if (input === "" || input == null || !/^\d{1,12}$/.test(String(input))) return null;
    return Number(input);
  }

  function precheck(profile) {
    const edition = yearly[profile.year];
    if (profile.county !== "chiayi" || !edition) return null;
    const enteredCount = value(profile.count);
    const count = enteredCount >= 1 && enteredCount <= 99 ? enteredCount : null;
    const annual = value(profile.income);
    const assets = value(profile.assets);
    const property = value(profile.property);
    const input = [annual, assets, property];
    const denom = [count ? count * 12 : 0, count || 0, 1];
    const rows = amounts.map((dimension, index) => {
      const known = input[index] != null && denom[index] > 0;
      return {
        ...dimension,
        estimate: known ? input[index] / denom[index] : null,
        low: compare(edition.low[index]),
        mid: compare(edition.mid[index]),
      };
      function compare(limit) {
        return { limit, signal: !known ? "unknown" : input[index] <= limit * denom[index] ? "inside" : "over" };
      }
    });
    const review = [];
    if (profile.household !== "checked") review.push("哪些家人依法應列入計算，請先向公所確認。");
    if (profile.residence !== "same") review.push("請確認這一戶要列計的人，是否實際住在戶籍所在的縣市。");
    if (profile.days !== "yes") review.push("請確認這一戶要列計的人，最近一年是否都在國內居住超過 183 天。");
    if (profile.situation && profile.situation !== "none") review.push("已有特殊情形，需要人工確認。預檢不會自動把任何家人排除。");
    if (rows.some(row => row.estimate == null)) review.push("空白資料維持待補。請勿把不知道的金額填成 0。");
    return { edition, rows, review };
  }

  const datePattern = /^\d{4}-\d{2}-\d{2}$/;
  function validDate(date) {
    if (typeof date !== "string" || !datePattern.test(date)) return false;
    const parsed = new Date(date + "T12:00:00Z");
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
  }

  function dayGap(date, now = today()) {
    if (!validDate(date) || !validDate(now)) return null;
    return Math.round((Date.parse(date) - Date.parse(now)) / 86400000);
  }

  function access(resource, profile, now = today()) {
    if (resource.school && profile.school && profile.school !== "ccu") return "outside";
    if (resource.county && profile.county && profile.county !== "chiayi" && profile.county !== "unknown") return "outside";
    if (resource.close && resource.close < now) return "closed";
    if (resource.open && resource.open > now) return "future";
    const status = profile.status;
    const currentCert = !profile.expiry || profile.expiry >= now;
    if (resource.gate === "low") return status === "low" && currentCert ? "ready" : "later";
    if (resource.gate === "lowmid" && (!["low", "mid"].includes(status) || !currentCert)) return "later";
    return resource.gate === "verify" || (resource.school && !profile.school && !resource.channel) ||
      (resource.county && profile.county !== "chiayi") ||
      (resource.localResidence && (profile.county !== "chiayi" || profile.residence !== "same")) ? "verify" : "ready";
  }

  const scholarshipOrder = { dated: 0, rolling: 1, future: 2, confirm: 3, later: 4, "": 5, closed: 6, outside: 7 };

  function scholarshipStage(resource, profile, now = today()) {
    if (resource.type !== "scholarship" || resource.channel) return "";
    const state = access(resource, profile, now);
    if (["closed", "future", "outside", "later"].includes(state)) return state;
    if (validDate(resource.close)) return "dated";
    return resource.rolling ? "rolling" : "confirm";
  }

  function compareScholarships(a, b, profile, now = today()) {
    const first = scholarshipStage(a, profile, now);
    const second = scholarshipStage(b, profile, now);
    if (first !== second) return scholarshipOrder[first] - scholarshipOrder[second];
    if (first === "closed") return b.close.localeCompare(a.close);
    if (first === "dated") {
      const relevantClose = item => profile.school !== "other" && item.campusClose >= now ? item.campusClose : item.close;
      return relevantClose(a).localeCompare(relevantClose(b)) || a.close.localeCompare(b.close);
    }
    if (first === "future") return a.open.localeCompare(b.open);
    return 0;
  }

  function campusCheck(data) {
    const cutoff = data.level === "bachelor" ? 900000 : data.level === "graduate" ? 700000 : null;
    const income = value(data.income);
    const interest = value(data.interest);
    const property = value(data.property);
    const grade = data.grade === "" || data.grade == null ? null : Number(data.grade);
    return [
      ["應計家庭人口年所得", cutoff == null || income == null ? "unknown" : income < cutoff ? "inside" : "over", cutoff ? `低於 ${cutoff.toLocaleString("zh-TW")} 元` : "先選學制"],
      ["家庭利息所得", interest == null ? "unknown" : interest <= 20000 ? "inside" : "over", "不超過 20,000 元。優惠存款等例外依校方公告"],
      ["應計家庭人口不動產", property == null ? "unknown" : property <= 6500000 ? "inside" : "over", "不超過 6,500,000 元"],
      ["前一學期總平均", data.exempt === "yes" ? "check" : grade == null || !Number.isFinite(grade) ? "unknown" : grade > 60 ? "inside" : "over", "高於 60 分。新生、轉學生等例外由學校確認"],
    ];
  }

  function evidenceSuggestions(text) {
    const signals = [
      ["unreachable", /失聯|聯絡不到|找不到(家人|爸爸|媽媽|父母)|拿不到.{0,8}(家人|戶籍|財稅|父母).{0,5}資料/],
      ["support", /未受扶養|沒(有)?(收到|拿到|得到).{0,9}(扶養|生活費|資助)|不(願|再)?給.{0,4}生活費|沒有提供.{0,4}(扶養|生活費)/],
      ["assets", /(親人|家人|父|母).{0,8}(名下|有房|有地|財產).{0,12}(沒有|沒|未|不).{0,6}(支援|給|扶養|幫)/],
      ["income", /收入(突然|大幅|變|減|中斷)|非自願離職|被資遣|突然失業|收入少了/],
      ["denied", /駁回|審查.{0,4}(未通過|不通過)|(收到|接到).{0,8}(退件|未通過)/],
    ];
    const sentences = String(text).split(/[，。！？\r\n]/);
    return signals.filter(([, pattern]) => sentences.some(sentence => {
      const match = pattern.exec(sentence);
      return match && !/(並未|沒有|未曾|並非|不是|如果).{0,4}$/.test(sentence.slice(0, match.index));
    })).map(([id]) => id);
  }

  function priority(resource, profile, now = today()) {
    const nowRank = { ready: 0, verify: 15, later: 25, future: 35, closed: 50, outside: 60 };
    let points = nowRank[access(resource, profile, now)];
    if (resource.type === profile.need) points -= 5;
    if (profile.need === "urgent" && resource.type === "urgent") points -= 5;
    const until = dayGap(resource.close, now);
    if (until != null && until >= 0 && until <= 7) points -= 3;
    return points;
  }

  function matchingConflicts(tracked, relationships) {
    const active = id => tracked[id] && tracked[id].progress !== "stopped";
    return relationships.filter(rule => rule.ids.every(active));
  }

  function calendar(items) {
    const clean = text => String(text).replaceAll("\\", "\\\\").replaceAll("\n", "\\n").replaceAll(",", "\\,").replaceAll(";", "\\;");
    const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
    const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Bridge//Student aid//ZH", "CALSCALE:GREGORIAN"];
    for (const event of items) {
      if (!validDate(event.date)) continue;
      lines.push("BEGIN:VEVENT", `UID:${clean(event.id)}-${event.date}@bridge.local`, `DTSTAMP:${stamp}`,
        `DTSTART;VALUE=DATE:${event.date.replaceAll("-", "")}`, `SUMMARY:${clean(event.label)}`,
        "BEGIN:VALARM", "TRIGGER:-P1D", "ACTION:DISPLAY", "DESCRIPTION:Bridge 提醒", "END:VALARM", "END:VEVENT");
    }
    const encoder = new TextEncoder();
    const folded = lines.concat("END:VCALENDAR", "").map(line => {
      let length = 0;
      let result = "";
      for (const character of line) {
        const bytes = encoder.encode(character).length;
        if (length + bytes > 75) { result += "\r\n "; length = 1; }
        result += character;
        length += bytes;
      }
      return result;
    });
    return folded.join("\r\n");
  }

  const result = { law, chiayiRule, yearly, statuses, needs, today, currentYear, value, precheck, validDate, dayGap, access,
    priority, scholarshipStage, compareScholarships, campusCheck, evidenceSuggestions, matchingConflicts, calendar };
  if (typeof module !== "undefined" && module.exports) module.exports = result;
  root.BridgeRules = result;
})(globalThis);
