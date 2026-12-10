(() => {
  "use strict";

  const examples = {
    change: "家人上個月突然失業，這個月的房租有困難。我手上有離職證明。",
    denied: "我收到未通過通知，上面寫有家庭成員的財產要列入計算。我手上有未通過通知。",
  };
  const flows = {
    family: { label: "失聯、未扶養或家人有財產", steps: ["people", "support", "impact"], optional: ["property", "care"] },
    change: { label: "收入突然減少", steps: ["change", "impact"] },
    denied: { label: "收到未通過或補件通知", steps: ["notice", "issue"] },
  };
  const steps = {
    bereavement: {
      label: "家人過世",
      ask: "家人過世後，這次申請需要先說明什麼？手邊資料還不齊時，可以先做哪一步？",
    },
    people: {
      label: "家人與聯絡情況", fact: "你目前能安全聯絡到這位家人嗎？可以回答「可以」或「聯絡不到」。",
      basis: "申請福利時，家戶列計原則與哪些情形可排除計算，由受理單位依個案判斷。",
      record: "手邊有能說明聯絡情況的資料嗎？若知道大約多久聯絡不到，也可以只補時間。如果聯絡不安全，可略過。",
      ask: "若無法取得家人資料，哪些資料可以由機關查調？能否先提供自述，或請社工協助釐清應列入的家人？",
      pattern: /失聯|聯絡|聯繫|找不到|離異|離婚|分居|家人名下|家人有.{0,6}財產/,
    },
    support: {
      label: "實際有沒有收到扶養", fact: "最近有沒有收到這位家人給的生活費或其他支援？如果知道，可說大約從何時開始、是否固定。",
      basis: "特殊情形評估會看扶養是否實際履行。家人名下的資產和你實際收到的支援，是兩件要釐清的事。",
      record: "你提到家人給的支援情況。大約從何時開始？如果手邊有能說明那段時間收支的資料，也可以只寫名稱，例如入帳紀錄。",
      ask: "我手上的資料不足以說明實際扶養。可以先提供自述，請社工訪談或由承辦說明可接受的替代資料嗎？",
      pattern: /生活費|扶養|撫養|匯款|轉帳|入帳|給過|給錢|金援|寄過|寄來|補貼|資助|給我|沒給|沒拿到.{0,5}錢|家裡.{0,4}幫忙/,
    },
    impact: {
      label: "生活或就學受到的影響", fact: "現在最難負擔的是學費、房租、生活費，還是其他支出？可以只寫對你造成的影響。",
      basis: "因未受扶養而生活陷於困境，是特殊情形由主管機關訪視評估的事項之一。",
      record: "你手邊有能顯示目前支出或困難的資料嗎？例如繳費通知。也可以先整理自述。",
      ask: "我需要說明目前的就學或生活困難。這類資料可用於哪些項目？如果暫時拿不到，學生可以先做什麼？",
      pattern: /學費|學雜費|繳費|房租|租金|生活費.{0,5}(負擔|困難)|付不起|付不出|打工|伙食|吃飯.{0,6}困難|住宿費/,
    },
    property: {
      label: "財產資料與採計疑問",
      record: "你想核對的財產資料，有出現在申請通知或其他資料上嗎？可以只寫資料名稱或你想確認的項目。",
      ask: "請問這筆財產是否計入？採用的資料與金額是什麼？如果和我手上的資料不同，可以怎麼請承辦核對？",
      pattern: /土地|地價|市價|市值|實價|估價|估值|不動產|房產|財產|房屋現值|登記金額|採計金額/,
    },
    care: {
      label: "家中照顧與支出負擔",
      record: "照顧家人目前最影響的是你的支出、上課時間或打工時間？先記你願意說的部分即可。",
      ask: "家中有照顧支出或時間負擔。可以如何說明目前的影響？有哪些照顧或助學窗口可以先詢問？",
      pattern: /(?:我(?:們|家)?|家裡|家中).{0,10}(?:照顧|照護|照料|負擔|扶養|撫養).{0,18}(?:家人|親人|長輩|阿公|阿嬤|爺爺|奶奶|父|母|伯|叔|姑|姨|祖父|祖母)|照顧費|照護費|看護費|照顧負擔|照護負擔|長照支出/,
    },
    change: {
      label: "收入何時出現變動", fact: "大約何時開始，家裡少了哪一筆收入？可以只說變動和時間。",
      record: "有文件記載收入變動或發生日期嗎？可以只填資料名稱。",
      ask: "家中近期收入有變動，請問這次申請採計哪段期間？可先用哪種資料說明變動？",
      pattern: /收入|失業|離職|減薪|停工|減班|沒了工作|工作沒了/,
    },
    notice: {
      label: "通知與回覆時間", fact: "大約何時收到通知？可以只說收到的日期，不用貼案號。",
      deadline: "通知上有寫補件或回覆期限嗎？可以直接回覆日期，例如「12 月 12 日」。",
      record: "手邊有通知或收件資訊嗎？可以只記資料名稱。",
      ask: "可以請承辦確認通知送達日、需要回覆的期限，以及我可以聯絡的窗口嗎？",
      pattern: /收到|期限|截止|通知|補件日期|幾天/,
    },
    issue: {
      label: "通知上需要釐清的理由", fact: "通知上寫的是家庭成員、所得財產、缺文件，還是其他理由？可用自己的話說。",
      record: "是否有能對應通知理由的資料？資料不齊也可先請承辦說明。",
      ask: "想請承辦說明通知上的具體理由、還能補充哪些資料，以及可用的後續程序與期限。",
      pattern: /理由|寫|計算|缺件|缺文件|資格|財產|所得|補件/,
    },
  };
  const knownDocs = [
    { name: /死亡證明(?:書)?|除戶(?:戶籍)?謄本/, key: "bereavement" },
    { name: /(?:學雜費|學費)?繳費(?:通知|單|證明)|學費(?:欠費通知|收據)|租約|房租收據|住宿費收據/, key: "impact" },
    { name: /入帳紀錄|匯款紀錄|轉帳紀錄|銀行交易明細/, key: "support" },
    { name: /聯絡紀錄|退件信封|通聯紀錄/, key: "people" },
    { name: /離職證明|非自願離職證明|薪資單/, key: "change" },
    { name: /未通過通知|駁回通知|補件通知|收件收據/, key: "notice" },
  ];

  const escapeHtml = value => String(value).replace(/[&<>"']/g, part => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[part]);
  const loopback = ["127.0.0.1", "localhost"].includes(location.hostname) && location.protocol === "http:";
  let modelReady = false;
  let modelChecked = !loopback;
  const clauses = /[。；，,!?！？\n]|而且|另外|同時/;
  const uncertainty = /假設|是不是|會不會|能不能|如果|假如|不確定|不知道|好像|聽說/;
  const deathWords = /過世|去世|離世|往生|身故|亡故|逝世|病逝|死亡|死了|不在人世/;
  const deathTime = /^(?:在|於|民國|已經|已|早就|剛剛?|最近|之前|前年|去年|今年|上個月|上週|上星期|上禮拜|前幾天|前幾週|前幾年|前幾個月|前天|昨天|今天|年初|年底|左右|那天|車禍|因病|[\d０-９零〇一二兩三四五六七八九十百年月日號週天個前後/\s-])*$/;
  const familySubject = /^(?:更正[：:\s]*|其實\s*)?(?:(?:前年|去年|今年|前天|昨天|今天|最近)\s*)?(?:(?:我們|我)(?:的)?\s*)?(?:媽媽|媽咪|母親|母|媽|爸爸|父親|父母|爸媽|父|爸|阿公|阿嬤|祖父|祖母|外公|外婆|爺爺|奶奶|兄弟|姊妹|姐妹|哥哥|姊姊|姐姐|弟弟|妹妹|家人|親人|家裡有人|家中有人|丈夫|妻子|配偶|先生|太太|兒子|女兒)/;

  function bereavementQuote(state, text) {
    if (state.stage === "clarify-absence" && /^(?:他|她)?(?:已經|已)?(?:過世|去世|離世|往生|身故|亡故|逝世|病逝|死亡|死了|不在人世)了?$/.test(text)) {
      return "家人" + text.replace(/^[他她]/, "");
    }
    const subject = text.match(familySubject)?.[0];
    if (!subject || uncertainty.test(text)) return "";
    const detail = text.slice(subject.length);
    const event = detail.match(deathWords);
    if (!event || !deathTime.test(detail.slice(0, event.index))) return "";
    const end = subject.length + event.index + event[0].length;
    const tail = text.slice(end);
    if (/^(?:了)?\s*(?:嗎|證明|通知|登記|日期|原因|是假|的消息)/.test(tail)) return "";
    return /^(?:了)?(?:[\s\d０-９零〇一二兩三四五六七八九十年月日週天個多前後]*)$/.test(tail)
      ? text : text.slice(0, end + Number(tail.startsWith("了")));
  }

  function followupAllowed(state, key) {
    return key !== "bereavement" && !(state.bereavementContext && (key === "people" || key === "support"));
  }

  function unclearFamilyAbsence(text) {
    return text.split(clauses).some(part => {
      const quote = part.trim();
      const subject = quote.match(familySubject)?.[0];
      return subject && /^(?:現在|剛剛?|已經)?\s*(?:不在了|走了)$/.test(quote.slice(subject.length).trim());
    });
  }
  const possesses = /(?:手上|手邊|我有|已經有|持有)/;
  const missing = /沒有|還沒|拿不到|找不到|只有在/;
  const reachable = "我目前可以安全聯絡到這位家人。";
  const unreachable = "我目前聯絡不到這位家人。";
  const unsafeContact = "我目前不方便安全聯絡這位家人。";
  const cashSupport = /(?:塞|遞|拿|給|匯|寄)(?:了|給)?我.{0,10}(?:現金|[零一二兩三四五六七八九十百千萬幾\d]+\s*(?:元|塊|點錢))/;
  const deadlineCue = /期限|截止|限期|前\s*(?:要|須|得)?\s*(?:補件|回覆|繳交)/;
  const datePattern = /(?<!\d)(?:(民國)?\s*(\d{2,4})\s*年\s*)?(\d{1,2})\s*月\s*(\d{1,2})\s*[日號]|(?<![\d/-])(?:(\d{4})[/-])?(\d{1,2})[/-](\d{1,2})(?![\d/-])/g;
  const correctionCue = /更正|改成|補充修正|(?:前面|之前|剛才|剛剛).{0,10}(?:說錯|寫錯|講錯|不對)/;
  const noticeIntake = /(?:收到|接到|拿到).{0,10}(?:補件通知|未通過通知|駁回通知|審查通知)|(?:補件|回覆)(?:截止|期限)/;

  function mentionsNotice(text) {
    return text.split(clauses).some(part => noticeIntake.test(part) && !uncertainty.test(part) &&
      !/(?:還沒|沒有|尚未|怕會|可能會)(?:收到|接到|拿到)/.test(part));
  }

  function armedButton(button, label) {
  if (button.dataset.armed === "1") return true;
  button.dataset.armed = "1";
  button.dataset.label = button.textContent;
  button.textContent = label;
  setTimeout(() => {
    if (button.isConnected && button.dataset.armed === "1") { button.dataset.armed = ""; button.textContent = button.dataset.label; }
  }, 5000);
  return false;
}

function create(initial) {
    return { flow: initial === "income" ? "change" : initial === "denied" ? "denied" : "family", rows: {}, focus: "", stage: "", input: "", pending: null, busy: false, bereavementContext: false,
      log: [], draft: null, questionOpen: false, docKey: "", docName: "", noticeDeadline: "", offerNotice: false, triageReviewed: false, status: "", mode: "", sample: false, exampleAvailable: true };
  }

  const mainKeys = state => flows[state.flow].steps;
  const extraKeys = state => ["bereavement", ...(flows[state.flow].optional ?? [])];
  const keys = state => [...mainKeys(state), ...extraKeys(state).filter(key => {
    const item = state.rows[key];
    return item && (item.claims.length || item.docs.length || item.deferred);
  })];
  function row(state, key) {
    return state.rows[key] ??= { claims: [], docs: [], deferred: false, asked: new Set() };
  }

  function stageFor(state, key) {
    const item = row(state, key);
    if (key === "notice" && !state.noticeDeadline && !item.asked.has("deadline") && (item.claims.length || item.docs.length)) return "deadline";
    return item.claims.length || !steps[key].fact ? "record" : "fact";
  }

  function openKeys(state) {
    return keys(state).filter(key => {
      if (!followupAllowed(state, key)) return false;
      const item = row(state, key);
      const stage = stageFor(state, key);
      if (item.deferred || item.asked.has(stage)) return false;
      if (key === "people" && item.claims.includes(reachable)) return false;
      return stage === "deadline" || !item.claims.length || !item.docs.length;
    });
  }

  function nextKey(state, suggested, first) {
    const eligible = openKeys(state);
    if (eligible.includes(first)) return first;
    if (eligible.includes("notice") && stageFor(state, "notice") === "deadline") return "notice";
    const factFirst = eligible.filter(key => stageFor(state, key) === "fact");
    const priority = factFirst.length ? factFirst : eligible;
    return priority.includes(suggested) ? suggested : priority[0] || "";
  }

  function addLog(state, who, text) {
    state.log.push({ who, text });
    if (state.log.length > 18) state.log.shift();
  }

  function knownDocumentProposals(text, allowed) {
    const proposals = [];
    for (const sentence of text.split(clauses)) {
      if (!possesses.test(sentence) || missing.test(sentence) || uncertainty.test(sentence)) continue;
      for (const { name, key } of knownDocs) {
        const quote = sentence.match(name)?.[0];
        if (quote && allowed.includes(key)) proposals.push({ key, quote, kind: "doc" });
      }
    }
    return proposals;
  }

  function contactReply(state, text) {
    if (state.focus !== "people" || state.stage !== "fact" || deathWords.test(text)) return null;
    const first = text.split(clauses, 1)[0].trim();
    const positive = /^(?:我(?:們)?\s*)?(?:現在)?(?:可以(?:安全)?(?:聯絡(?:到)?(?:他|她|家人)?|跟(?:他|她)聯絡)?|能(?:安全)?聯絡(?:到)?(?:他|她|家人)?|聯絡得上|聯絡得到|找得到)(?:的|啊|喔|呀)?$/;
    const negative = /^(?:我(?:們)?\s*)?(?:現在)?(?:聯絡不到(?:他|她|家人)?|聯絡不上|找不到)$/;
    const notSafeOrAble = /^(?:我(?:們)?\s*)?(?:現在)?(?:不行|不可以|不能(?:安全聯絡)?)$/;
    const unsafe = /聯絡.{0,10}(?:不安全|有危險|有風險)|不敢聯絡/;
    const unclear = /(?:可能|也許|大概|不確定).{0,8}(?:聯絡|安全)|不知道.{0,6}(?:聯絡|安全)|聯絡不到|聯絡不上/;
    if (unsafe.test(text) || notSafeOrAble.test(first)) return { key: "people", quote: unsafeContact, kind: "claim" };
    if (negative.test(first)) return { key: "people", quote: unreachable, kind: "claim" };
    if (positive.test(first) && !unclear.test(text)) return { key: "people", quote: reachable, kind: "claim" };
    return null;
  }

  function validCalendarPart(match) {
    const [, roc, labeledYear, labeledMonth, labeledDay, year, month, day] = match;
    const fullYear = labeledYear ? Number(labeledYear) + (roc ? 1911 : 0) : Number(year || 2000);
    const date = [String(fullYear).padStart(4, "0"), (labeledMonth || month).padStart(2, "0"), (labeledDay || day).padStart(2, "0")].join("-");
    return BridgeRules.validDate(date);
  }

  function deadlineReply(state, text) {
    if (state.flow !== "denied") return { context: false, quote: "" };
    const focused = state.focus === "notice" && state.stage === "deadline";
    const dates = new Set();
    let context = false;
    for (const part of text.split(clauses)) {
      if (uncertainty.test(part)) continue;
      const segment = part.normalize("NFKC").trim();
      const matches = [...segment.matchAll(datePattern)];
      if (!deadlineCue.test(part) && !(focused && matches.length === 1 && matches[0][0].trim() === segment)) continue;
      context ||= matches.length > 0;
      if (matches.length === 1 && validCalendarPart(matches[0])) dates.add(matches[0][0].trim());
      else if (matches.length > 1) return { context: true, quote: "" };
    }
    return { context, quote: dates.size === 1 ? [...dates][0] : "" };
  }

  function guidedProposals(state, text) {
    const allowed = mainKeys(state);
    const docs = knownDocumentProposals(text, [...allowed, "bereavement"]);
    const contact = contactReply(state, text);
    const claims = contact ? [contact] : [];
    for (const part of text.split(clauses)) {
      const quote = part.trim();
      if (deathWords.test(quote)) {
        const statement = bereavementQuote(state, quote);
        if (statement) claims.push({ key: "bereavement", quote: statement, kind: "claim" });
        continue;
      }
      if (!quote || uncertainty.test(quote) || deadlineReply(state, quote).context ||
        (possesses.test(quote) || missing.test(quote)) && knownDocs.some(item => item.name.test(quote))) continue;
      const key = [...extraKeys(state), ...allowed].find(candidate => steps[candidate].pattern?.test(quote) ||
        candidate === "support" && cashSupport.test(quote));
      if (key) claims.push({ key, quote, kind: "claim" });
    }
    const deadline = deadlineReply(state, text).quote;
    return [...(deadline ? [{ key: "notice", quote: deadline, kind: "deadline" }] : []), ...claims, ...docs];
  }

  function overlapsKnownItem(state, item, local) {
    return local.some(candidate => {
      if (candidate.kind !== "claim" || extraKeys(state).includes(candidate.key)) {
        return item.quote.includes(candidate.quote) || candidate.quote.includes(item.quote);
      }
      return candidate.key !== item.key && item.quote.includes(candidate.quote);
    });
  }

  async function readTurn(state, text, signal) {
    const local = guidedProposals(state, text);
    if (!modelReady) return { proposals: local, next: "", mode: loopback ? "引導模式 · 本機 AI 未連線" : "引導模式 · 頁面規則" };
    if (deathWords.test(text) || unclearFamilyAbsence(text)) return { proposals: local, next: "", mode: "本機 AI 可用 · 本輪以引導整理" };
    const contact = contactReply(state, text);
    if (text.split(clauses).filter(part => part.trim()).length === 1 && (contact && local.length === 1 || deadlineReply(state, text).context)) {
      return { proposals: local, next: "", mode: "本機 AI 可用 · 短答以引導整理" };
    }
    try {
      const response = await fetch("/api/agent", {
        method: "POST", headers: { "Content-Type": "application/json" }, signal,
        body: JSON.stringify({ text, keys: mainKeys(state), open: openKeys(state).filter(key => mainKeys(state).includes(key)),
          focus: mainKeys(state).includes(state.focus) ? state.focus : "" }),
      });
      if (!response.ok) throw new Error("local inference unavailable");
      const reply = await response.json();
      if (!Array.isArray(reply.quotes) || !mainKeys(state).includes(reply.next) && reply.next !== "") throw new Error("invalid response");
      const proposals = reply.quotes.filter(item => mainKeys(state).includes(item?.key) && typeof item.quote === "string" &&
        item.quote.trim() && text.includes(item.quote) &&
        !text.split(clauses).some(part => part.includes(item.quote) && (uncertainty.test(part) || deadlineReply(state, part).context)) &&
        !overlapsKnownItem(state, item, local))
        .map(item => ({ ...item, kind: "claim" }));
      return { proposals: [...local, ...proposals], next: reply.next, mode: "本機 AI · Qwen" };
    } catch {
      return { proposals: local, next: "", mode: "本機 AI 未完成 · 本輪用引導模式" };
    }
  }

  function supportStance(quote) {
    if (/(?:不曾|從沒|都沒有|完全沒有).{0,5}(?:收到|收過|拿到|給我)/.test(quote)) return "none";
    if (/沒(?:有)?(?:收到|收過|拿到)|不(?:曾|會)給我/.test(quote)) return "";
    return /(?:有|曾|偶爾).{0,6}(?:收到|收過|拿到)|給我|塞我/.test(quote) || cashSupport.test(quote) ? "received" : "";
  }

  function uniqueProposals(state, proposals, text) {
    const unique = [];
    for (const candidate of proposals) {
      const { key, kind, quote } = candidate;
      const item = row(state, key);
      const list = kind === "deadline" ? [state.noticeDeadline] : kind === "doc" ? item.docs : item.claims;
      if (list.includes(quote) || unique.some(item => item.key === key && item.kind === kind &&
        (item.quote.includes(quote) || quote.includes(item.quote)))) continue;
      const stance = kind === "claim" && key === "support" ? supportStance(quote) : "";
      const previous = kind === "claim" ? item.claims.filter(old => {
        const prior = stance && supportStance(old);
        return correctionCue.test(text) || prior && prior !== stance;
      }) : [];
      unique.push(previous.length ? { ...candidate, previous } : candidate);
    }
    return [...unique.filter(item => item.kind !== "claim"), ...unique.filter(item => item.kind === "claim")].slice(0, 8);
  }

  function question(state, suggested, first) {
    state.focus = nextKey(state, suggested, first);
    state.questionOpen = true;
    if (!state.focus) return "目前能整理的項目都已看過。可以先產生諮詢草稿，或回到右方補上你拿得到的資料。";
    state.stage = stageFor(state, state.focus);
    row(state, state.focus).asked.add(state.stage);
    if (state.bereavementContext && state.focus === "impact" && state.stage === "fact") {
      return "有想先處理的事嗎？例如學費或生活開銷。你也可以先整理諮詢草稿，其他情況之後再補。";
    }
    return steps[state.focus][state.stage];
  }

  function applyTurn(state, accepted, skipped) {
    const from = state.focus;
    const suggested = state.pending?.next;
    const contextual = accepted.find(item => extraKeys(state).includes(item.key) && !state.rows[item.key]?.claims.length)?.key;
    for (const item of accepted) {
      const target = row(state, item.key);
      if (item.kind === "deadline") {
        state.noticeDeadline = item.quote;
        continue;
      }
      if (item.replaces) target.claims = target.claims.filter(claim => claim !== item.replaces);
      const values = item.kind === "doc" ? target.docs : target.claims;
      if (values.length < 8 && !values.includes(item.quote)) values.push(item.quote);
    }
    if (skipped && from) row(state, from).deferred = true;
    state.pending = null;
    state.draft = null;
    let lead = accepted.length ? "已按你的回答更新整理。" : "這段先留在對話裡，可以繼續整理其他項目。";
    if (accepted.some(item => item.quote === reachable)) lead = "已記下你目前可以聯絡到這位家人。";
    if (accepted.some(item => item.kind === "deadline")) lead = "已記下通知上的回覆期限，會一併放入草稿。";
    if (accepted.some(item => item.replaces)) lead = "已用你確認的說法取代所選的舊自述。";
    if (skipped && from) lead = "已把「" + steps[from].label + "」列為請承辦協助。";
    const follow = question(state, suggested, contextual);
    addLog(state, "agent", lead + "\n\n" + follow);
  }

  function makeDraft(state) {
    const topic = state.flow === "family" && state.rows.bereavement?.claims.length ? "家人過世與申請資料" : flows[state.flow].label;
    const lines = ["Bridge｜舉證諮詢草稿", ...(state.sample ? ["【使用虛構示範內容】"] : []), "", "想詢問的情況｜" + topic, "", "一、我確認的自述"];
    const hasClaims = keys(state).some(key => row(state, key).claims.length);
    if (!hasClaims) lines.push("・目前沒有確認的自述。");
    for (const key of keys(state)) {
      for (const claim of row(state, key).claims) lines.push("・" + steps[key].label + "｜" + claim);
    }
    lines.push("", "二、手邊有的資料（用途待承辦確認）");
    if (!keys(state).some(key => row(state, key).docs.length)) lines.push("・目前沒有登記資料。");
    for (const key of keys(state)) {
      for (const doc of row(state, key).docs) lines.push("・" + steps[key].label + "｜" + doc);
    }
    if (state.noticeDeadline) lines.push("", "回覆期限（依我提供的通知內容）｜" + state.noticeDeadline);
    lines.push("", "三、希望承辦協助的問題");
    const relevant = keys(state).filter(key => {
      const item = row(state, key);
      return item.deferred || item.claims.length || item.docs.length || key === "notice" && state.noticeDeadline;
    });
    const order = [...relevant.filter(key => row(state, key).deferred), ...relevant.filter(key => !row(state, key).deferred)];
    if (!order.length) lines.push("・想先確認由哪個窗口受理，以及接下來需要準備什麼。");
    for (const key of order) {
      const item = row(state, key);
      const status = item.deferred ? "暫時拿不到／不確定" : item.docs.length ? "請確認用途" : "還沒有登記資料";
      const ask = key === "bereavement" && !item.claims.length ? "請問手邊的資料可否先用來諮詢？還需要準備什麼？" : steps[key].ask;
      lines.push("・" + steps[key].label + "（" + status + "）｜" + ask);
    }
    lines.push("", "這份草稿由我核對後自行分享。資料可否使用及資格認定由受理單位確認。");
    return lines.join("\n");
  }

  function nextContact(state) {
    const missingKey = ["people", "support"].find(key => state.rows[key]?.deferred);
    if (state.flow === "denied") return { href: "#today-notice", text: "先問通知上列的窗口，確認這次需要回覆的日期與項目。" };
    if (state.rows.bereavement?.claims.length) {
      return { href: "#help", text: "可以先向承辦說明家人過世，再問現有資料能不能先用來諮詢。" };
    }
    if (state.flow === "change") return { href: "#today-living", text: "生活費或住處有時間壓力時，可以先問 1957，文件可另外整理。" };
    if (missingKey) return { href: "#today-family", text: steps[missingKey].ask };
    if (["people", "support", "property"].some(key => state.rows[key]?.claims.length)) {
      return { href: "#today-family", text: "先問戶籍地公所社會福利窗口，哪些資料需要核對、現有資料能否先用來諮詢。" };
    }
    return { href: "#today", text: "可以先找最急的協助。需要時，再帶自己核對過的資料給承辦。" };
  }

  function ledger(state, law) {
    return keys(state).map(key => {
      const item = row(state, key);
      const tag = item.deferred ? "請承辦協助" : item.docs.length ? "有資料・用途待確認" : item.claims.length ? "有自述・缺資料" : "還沒整理";
      const claims = item.claims.map((value, index) => '<li><span>自述｜' + escapeHtml(value) + '</span><button class="proof-remove" type="button" data-proof="remove" data-key="' + key + '" data-kind="claims" data-index="' + index + '" aria-label="移除此則自述">移除</button></li>').join("");
      const docs = item.docs.map((value, index) => '<li><span>資料｜' + escapeHtml(value) + '</span><button class="proof-remove" type="button" data-proof="remove" data-key="' + key + '" data-kind="docs" data-index="' + index + '" aria-label="移除這份資料">移除</button></li>').join("");
      const blocked = state.busy || state.pending ? ' disabled' : '';
      const deadline = key === "notice" ? '<div class="proof-deadline"><p><strong>回覆期限</strong>｜' +
        (state.noticeDeadline ? escapeHtml(state.noticeDeadline) : '待確認') + '</p><div class="proof-row-actions">' +
        '<button type="button" class="button text" data-proof="edit-deadline"' + blocked + '>' + (state.noticeDeadline ? '更改期限' : '補答期限') + '</button>' +
        (state.noticeDeadline ? '<button type="button" class="button text" data-proof="clear-deadline"' + blocked + '>移除期限</button>' : '') + '</div></div>' : '';
      return '<section class="proof-row" data-ledger="' + key + '"><h3>' + steps[key].label + '</h3><span class="proof-row-state">' + tag + '</span>' +
        (claims || docs ? '<ul class="proof-records">' + claims + docs + '</ul>' : "") +
        deadline +
        (item.deferred ? '<p class="proof-dim">可先問：' + steps[key].ask + ' <a href="#help">查看協助窗口</a></p>' : "") +
        (steps[key].basis && state.flow === "family" ? '<details class="proof-basis"><summary>為什麼要整理這項？</summary><p>' + steps[key].basis + ' <a href="' + law + '" target="_blank" rel="noopener">社會救助法第 5 條</a></p></details>' : "") +
        '<div class="proof-row-actions"><button type="button" id="proof-add-' + key + '" class="button text" data-proof="doc" data-key="' + key + '">＋ 記下手邊的資料</button>' +
        (followupAllowed(state, key) && (item.deferred || item.asked.size && !item.docs.length && !item.claims.includes(reachable)) ?
          '<button class="button text" type="button" data-proof="reopen" data-key="' + key + '"' + (state.busy || state.pending ? ' disabled' : '') + '>補答這項</button>' : "") + '</div>' +
        (state.docKey === key ? '<form data-proof-form="doc" class="proof-doc-form"><label for="proof-doc-name">資料名稱</label><p id="proof-doc-hint" class="proof-dim">只填資料名稱，例如「戶籍謄本」「匯款紀錄」「學校通知」。先把原件留在自己手上。</p><input id="proof-doc-name" name="doc" maxlength="80" required aria-describedby="proof-doc-hint" value="' + escapeHtml(state.docName) + '"><div class="actions"><button class="button secondary" type="submit">加入這個項目</button><button class="button text" type="button" data-proof="cancel-doc" data-key="' + key + '">取消</button></div></form>' : "") + '</section>';
    }).join("");
  }

  function revisionChoice(previous, index) {
    if (!previous?.length) return "";
    return '<div class="proof-revision"><label for="proof-revision-' + index + '">這句要怎麼處理之前的自述？</label>' +
      '<select id="proof-revision-' + index + '" name="revision-' + index + '"><option value="">請選擇</option>' +
      previous.map((value, position) => '<option value="' + position + '">取代｜' + escapeHtml(value) + '</option>').join("") +
      '<option value="keep">兩句都保留，我在補充不同情況</option></select></div>';
  }

  function proposalView(pending) {
    return '<form data-proof-form="review" class="proof-review" novalidate><h3 id="proof-review" tabindex="-1">確認這輪整理</h3>' +
      '<p class="proof-dim">取消勾選你不想記下的內容。資料的用途由承辦確認。</p><fieldset><legend class="visually-hidden">選擇要留下的項目</legend>' +
      pending.proposals.map(({ kind, key, quote, previous }, index) => '<label class="proof-choice"><input type="checkbox" name="proposal" value="' + index + '" checked><span><strong>' +
        (kind === "deadline" ? "回覆期限" : kind === "doc" ? "資料" : "自述") + ' · ' + steps[key].label + '</strong><span>' + escapeHtml(quote) + '</span></span></label>' +
        revisionChoice(previous, index)).join("") +
      '</fieldset><div class="actions"><button class="button primary" type="submit">保留勾選，繼續</button><button class="button text" type="button" data-proof="discard">這輪都略過</button></div></form>';
  }

  function view(state, links) {
    const mode = state.mode || (modelReady ? "本機 AI · Qwen" : !modelChecked ? "引導模式 · 正在檢查 AI" :
      loopback ? "引導模式 · 本機 AI 未連線" : "引導模式 · 頁面規則");
    const instruction = '先用自己的話說，再一起整理：目前能說明什麼、還缺什麼、拿不到時可以請誰幫忙。';
    const disabled = state.busy || state.pending ? " disabled" : "";
    const hasDocs = keys(state).some(key => row(state, key).docs.length);
    const started = state.log.length || hasDocs || state.noticeDeadline;
    const contact = nextContact(state);
    return '<div class="proof-page"><header class="proof-hero"><div><h1 id="page-title" tabindex="-1">舉證協作</h1><p>' + instruction + '</p></div><span class="proof-mode" id="proof-mode" title="引導模式：沒有連接 AI，由頁面內建規則協助整理。不論哪種模式，每一項都由你確認後才記下。">' + mode + '</span></header>' +
      '<ol class="proof-steps" aria-label="三個步驟"><li>選哪件事卡住了</li><li>用自己的話說</li><li>核對後整理成草稿</li></ol>' +
      '<div class="proof-layout"><section class="panel proof-chat" aria-labelledby="proof-start"><div class="proof-start"><h2 id="proof-start">先說哪件事卡住了？</h2>' +
      '<label for="proof-flow" class="visually-hidden">選擇要整理的情況</label><select id="proof-flow"' + (started || disabled ? " disabled" : "") + '>' + Object.entries(flows).map(([key, flow]) => '<option value="' + key + '"' + (key === state.flow ? " selected" : "") + '>' + flow.label + '</option>').join("") + '</select></div>' +
      (state.log.length ? '<div class="proof-thread" aria-label="對話紀錄">' + state.log.map(chat => '<div class="proof-message ' + chat.who + '"><strong>' + (chat.who === "user" ? "你" : "Bridge") + '</strong><p>' + escapeHtml(chat.text) + '</p></div>').join("") + '</div>' : "") +
      '<div id="proof-turn" tabindex="-1" role="status" class="proof-notice">' + escapeHtml(state.status) + '</div>' +
      (state.pending ? proposalView(state.pending) : '<form data-proof-form="turn" class="proof-compose"><label for="proof-input">' + (state.questionOpen ? "你的補充（知道多少寫多少）" : "用自己的話說") + '</label>' +
      '<textarea id="proof-input" rows="3" maxlength="500" aria-describedby="proof-input-hint" placeholder="可以先寫目前遇到的困難，或哪份資料暫時拿不到。"' + disabled + '>' + escapeHtml(state.input) + '</textarea><p id="proof-input-hint" class="proof-dim">請省略姓名、身分證字號、帳號及原始文件。關閉頁面後，本次整理會清除。</p>' +
      (state.offerNotice ? '<div class="proof-contact-next"><p>這段提到補件或審查通知。可以切換情境，直接整理通知和回覆期限。</p><div class="actions">' +
        '<button type="button" id="proof-use-notice" class="button primary" data-proof="use-notice">整理通知與期限</button><button type="button" class="button text" data-proof="keep-flow">用目前情境繼續</button></div></div>' : '') +
      '<div class="actions"><button class="button primary" type="submit"' + disabled + '>' + (state.busy ? "正在整理…" : "幫我整理") + '</button>' +
      (state.busy && modelReady ? '<button class="button secondary" type="button" data-proof="skip-model">先用引導</button>' : "") +
      (state.exampleAvailable && examples[state.flow] ? '<button class="button secondary" type="button" data-proof="example"' + disabled + '>帶入虛構案例</button>' : "") +
      (state.focus ? '<button class="button secondary" type="button" data-proof="skip"' + disabled + '>拿不到／不知道</button>' : "") + '</div></form>') +
      '<div class="proof-utility"><a href="#help">找真人協助</a><a href="#today">先處理急事</a><a href="#evidence-form">改用逐項表單</a>' +
      (state.log.length ? '<button class="button text proof-mobile-jump" type="button" data-proof="ledger">看證據與缺口</button>' : "") +
      (started ? '<button class="button text" type="button" data-proof="reset">清除這次整理</button>' : "") + '</div></section>' +
      '<aside class="panel proof-ledger" aria-labelledby="proof-ledger-title"><h2 id="proof-ledger-title" tabindex="-1">我的證據與缺口</h2><p class="proof-dim">自述、手邊資料與要問的事，會一起帶進草稿。</p>' + ledger(state, links.law) +
      '<button class="button primary" type="button" data-proof="draft"' + (state.pending || state.busy || !started ? " disabled" : "") + '>整理成諮詢草稿</button></aside></div>' +
      (state.draft === null ? "" : '<section class="panel proof-draft"><h2 id="proof-draft" tabindex="-1">給承辦或社工的諮詢草稿</h2>' +
        '<div class="proof-contact-next"><h3>先問誰、怎麼開口</h3><p>' + contact.text + '</p><a class="button secondary" href="' + contact.href + '">找窗口和開口範例</a></div>' +
        '<p class="proof-dim">要給承辦看完整草稿時，可以先刪掉你不想分享的內容。</p><label class="visually-hidden" for="proof-draft-value">可修改的諮詢草稿</label><textarea id="proof-draft-value" rows="13">' +
        escapeHtml(state.draft) + '</textarea><div class="actions"><button class="button primary" type="button" data-command="follow-proof">把這件事加入追蹤</button><button class="button secondary" type="button" data-proof="download">下載文字檔</button><a class="button text" href="#plan">看現在可用的助學路徑</a></div></section>') +
      '<details class="proof-sources"><summary>整理依據與適用範圍</summary><p>《社會救助法》第五條第三項第九款涉及未履行扶養義務、因此生活陷困，以及主管機關訪視評估。失聯或離異本身不會自動排除家戶計算。這裡可整理諮詢問題，資格認定與文件使用方式由受理單位確認。</p><a href="' + links.law + '" target="_blank" rel="noopener">社會救助法</a><a href="' + links.chiayi + '" target="_blank" rel="noopener">嘉義縣規則修正動態</a><a href="#help">受理及協助窗口</a></details></div>';
  }

  function connect(ui) {
    const update = (state, id = "proof-turn") => ui.refresh(state, id);

    function finishTurn(state, text, result) {
      state.request = null;
      state.busy = false;
      state.mode = result.mode;
      const proposals = uniqueProposals(state, result.proposals, text);
      if (result.proposals.some(item => item.key === "bereavement")) {
        state.bereavementContext = true;
        if (proposals.some(item => item.key === "bereavement" && item.kind === "claim")) {
          addLog(state, "agent", "聽到家人過世，我很遺憾。你可以只勾選願意留下的內容，資料之後有需要再補。");
        }
      }
      state.pending = { proposals, next: result.next };
      const deadline = deadlineReply(state, text);
      const needsDate = deadline.context && !deadline.quote;
      if (!proposals.length && needsDate) {
        state.pending = null;
        state.focus = "notice";
        state.stage = "deadline";
        addLog(state, "agent", "這段有兩個日期或日期需要確認。可以再填通知上的回覆期限，例如「12 月 12 日」，也可以略過。");
      } else if (!proposals.length && unclearFamilyAbsence(text)) {
        state.pending = null;
        state.focus = "";
        state.stage = "clarify-absence";
        state.questionOpen = true;
        addLog(state, "agent", "你說家人不在了。是指家人已過世，還是目前不在身邊？如果不想說，可以先談現在最需要的協助。");
      } else if (!proposals.length) applyTurn(state, [], /^(?:不知道|拿不到|不確定|還沒有|沒有資料|沒有文件)[。！! ]*$/.test(text));
      else if (proposals.length === 1 && text.split(clauses).filter(part => part.trim()).length === 1 &&
        !proposals[0].previous && proposals[0].quote === contactReply(state, text)?.quote) applyTurn(state, proposals, false);
      state.status = state.pending ? "請確認這輪要記下的內容。" : "可以回答下一題或找承辦協助。";
      update(state, state.pending ? "proof-review" : "proof-input");
    }

    document.addEventListener("input", event => {
      const state = ui.state();
      if (!state) return;
      if (event.target.id === "proof-input") state.input = event.target.value;
      if (event.target.id === "proof-doc-name") {
        state.docName = event.target.value;
        event.target.setCustomValidity("");
      }
      if (event.target.id === "proof-draft-value") state.draft = event.target.value;
    });

    document.addEventListener("change", event => {
      const state = ui.state();
      if (event.target.matches(".proof-revision select")) event.target.setCustomValidity("");
      if (!state || event.target.id !== "proof-flow" || !Object.hasOwn(flows, event.target.value)) return;
      state.flow = event.target.value;
      state.offerNotice = false;
      state.docKey = "";
      state.docName = "";
      update(state, "proof-flow");
    });

    document.addEventListener("click", event => {
      const button = event.target.closest("button[data-proof]");
      const state = ui.state();
      if (!button || !state) return;
      const { proof, key } = button.dataset;
      if (proof === "example") {
        const example = examples[state.flow];
        if (!example) return;
        const input = document.getElementById("proof-input");
        if (state.input.trim()) { state.status = "輸入框已有文字，可先送出，或清空後再帶入案例。"; update(state, "proof-turn"); return; }
        state.input = example;
        state.sample = true;
        state.exampleAvailable = false;
        input.value = state.input;
        button.hidden = true;
        input.focus();
      } else if (proof === "use-notice" || proof === "keep-flow") {
        state.offerNotice = false;
        state.triageReviewed = true;
        if (proof === "use-notice" && mentionsNotice(state.input)) state.flow = "denied";
        button.closest("form").requestSubmit();
      } else if (proof === "skip" || proof === "discard") {
        if (proof === "skip") {
          addLog(state, "user", "這項暫時拿不到，或我不確定。");
        }
        applyTurn(state, [], proof === "skip");
        state.status = proof === "skip" ? "已更新要請承辦協助的問題。" : "已略過這輪建議。";
        update(state, "proof-input");
      } else if (proof === "skip-model" && state.request) {
        const { controller, text } = state.request;
        controller.abort();
        finishTurn(state, text, { proposals: guidedProposals(state, text), next: "", mode: "引導模式 · 本輪先繼續" });
      } else if (proof === "doc") {
        if (state.docKey !== key) state.docName = "";
        state.docKey = key;
        update(state, "proof-doc-name");
      } else if (proof === "cancel-doc") {
        state.docKey = "";
        state.docName = "";
        update(state, "proof-add-" + key);
      } else if (proof === "edit-deadline") {
        state.focus = "notice";
        state.stage = "deadline";
        state.questionOpen = true;
        row(state, "notice").asked.add("deadline");
        addLog(state, "agent", steps.notice.deadline);
        state.status = "可補上通知所寫的回覆日期。";
        update(state, "proof-input");
      } else if (proof === "clear-deadline") {
        state.noticeDeadline = "";
        state.draft = null;
        state.status = "已移除回覆期限。";
        update(state, "proof-turn");
      } else if (proof === "ledger") {
        document.getElementById("proof-ledger-title").focus();
      } else if (proof === "draft") {
        state.draft = makeDraft(state);
        update(state, "proof-draft");
      } else if (proof === "download") {
        ui.download(state.draft);
      } else if (proof === "reopen") {
        const item = row(state, key);
        item.asked.delete(stageFor(state, key));
        item.deferred = false;
        state.draft = null;
        addLog(state, "agent", question(state, "", key));
        state.status = "已回到這個項目。";
        update(state, "proof-input");
      } else if (proof === "remove") {
        row(state, key)[button.dataset.kind].splice(Number(button.dataset.index), 1);
        state.draft = null;
        state.status = "已更新這個項目。";
        update(state, "proof-add-" + key);
      } else if (proof === "reset" && armedButton(button, "再按一次確認清除")) {
        state.request?.controller.abort();
        ui.detachFollowup();
        Object.assign(state, create(state.flow === "change" ? "income" : state.flow), { request: null, status: "已清除這次資料。" });
        update(state, "proof-input");
      }
    });

    document.addEventListener("submit", async event => {
      const kind = event.target.dataset.proofForm;
      const state = ui.state();
      if (!state || !kind) return;
      event.preventDefault();
      if (kind === "doc") {
        const input = event.target.elements.doc;
        const name = input.value.trim();
        if (!name) { input.setCustomValidity("請填資料名稱。"); input.reportValidity(); return; }
        const known = knownDocs.find(doc => doc.name.test(name));
        if (known && known.key !== state.docKey) {
          input.setCustomValidity("這份資料先記在「" + steps[known.key].label + "」；請承辦確認它可以說明什麼。");
          input.reportValidity();
          return;
        }
        const docs = row(state, state.docKey).docs;
        if (!docs.includes(name) && docs.length < 8) docs.push(name);
        state.draft = null;
        const priorKey = state.docKey;
        state.docKey = "";
        state.docName = "";
        state.status = "已更新手邊資料。";
        update(state, "proof-add-" + priorKey);
      } else if (kind === "review" && state.pending) {
        const form = event.target;
        const accepted = [];
        for (const index of new FormData(form).getAll("proposal")) {
          const item = state.pending.proposals[Number(index)];
          if (!item) continue;
          if (!item.previous) { accepted.push(item); continue; }
          const selection = form.elements.namedItem("revision-" + index);
          if (!selection.value) {
            selection.setCustomValidity("選擇取代舊自述、補充另一個情況，或取消勾選這筆建議。");
            selection.reportValidity();
            return;
          }
          accepted.push({ ...item, replaces: item.previous[Number(selection.value)] });
        }
        applyTurn(state, accepted, false);
        state.status = "已更新證據與缺口。";
        update(state, "proof-input");
      } else if (kind === "turn" && !state.pending && !state.busy) {
        const text = state.input.trim();
        if (!text) { state.status = "可以先寫一件你知道的事，再按幫我整理。"; update(state, "proof-input"); return; }
        if (!state.log.length && state.flow === "family" && !state.triageReviewed && mentionsNotice(text) &&
          !Object.values(state.rows).some(item => item.docs.length)) {
          state.offerNotice = true;
          state.status = "可以先確認想用哪個整理方向。";
          update(state, "proof-use-notice");
          return;
        }
        state.offerNotice = false;
        state.exampleAvailable = false;
        state.input = "";
        state.busy = true;
        const request = { controller: new AbortController(), text };
        state.request = request;
        addLog(state, "user", text);
        state.status = modelReady ? "本機 AI 正在整理。也可以先用引導繼續。" : "正在整理這段描述…";
        update(state);
        const timeout = setTimeout(() => request.controller.abort(), 42000);
        const result = await readTurn(state, text, request.controller.signal);
        clearTimeout(timeout);
        if (state.request === request) finishTurn(state, text, result);
      }
    });

    if (loopback) fetch("/api/agent", { signal: AbortSignal.timeout(3000) }).then(response => response.ok ? response.json() : null)
      .then(result => { modelReady = Boolean(result?.ready); }).catch(() => {}).finally(() => {
        modelChecked = true;
        const state = ui.state();
        const badge = document.getElementById("proof-mode");
        if (state && badge && !state.mode) badge.textContent = modelReady ? "本機 AI · Qwen" : "引導模式 · 本機 AI 未連線";
      });
  }

  globalThis.BridgeProof = { create, view, connect };
})();
