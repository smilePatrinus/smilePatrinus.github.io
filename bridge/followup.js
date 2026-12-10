(() => {
  "use strict";

  const storageKey = "bridge-followups-v1";
  const topics = {
    school: "學費或學校助學", family: "福利身分或家人資料", notice: "補件或審查通知", living: "生活急難", other: "其他求助",
  };
  const firstSteps = {
    school: "問學校承辦，現有資料可以先交哪些，還有什麼期限。",
    family: "問福利窗口，有沒有可以先交的資料或可接受的替代資料。",
    notice: "向通知上的窗口確認回覆期限和這次要補的資料。",
    living: "先問 1957 或當地社福窗口，現在有哪些協助可詢問。",
  };
  const limit = { title: 64, reply: 320, next: 160 };
  const esc = value => String(value).replace(/[&<>"']/g, part => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[part]);
  const text = (value, max) => typeof value === "string" ? value.trim().slice(0, max) : "";

  function normalize(id, value) {
    const topic = Object.hasOwn(topics, value.topic) ? value.topic : "other";
    return { id, topic, title: text(value.title, limit.title) || topics[topic], reply: text(value.reply, limit.reply),
      next: text(value.next, limit.next), date: BridgeRules.validDate(value.date) ? value.date : "", done: value.done === true };
  }

  function create({ read = null, write = null } = {}) {
    const stored = () => {
      const list = read?.(storageKey);
      if (!Array.isArray(list)) return [];
      return list.filter(item => item && typeof item.id === "string" && /^[a-z\d-]{1,64}$/i.test(item.id))
        .map(item => ({ ...normalize(item.id, item), keep: true }));
    };
    const entries = new Map(stored().map(item => [item.id, item]));
    const links = new Map();
    const persist = (id, value) => {
      const records = stored().filter(item => item.id !== id);
      if (value) records.push(value);
      return write?.(storageKey, records.length ? records : null) ?? false;
    };
    let editing = null;
    let message = "";

    function start({ topic = "other", origin } = {}) {
      const existing = origin && [...links].find(([, linked]) => linked === origin);
      if (existing) {
        message = "";
        return existing[0];
      }
      const id = globalThis.crypto?.randomUUID?.() ?? "case-" + Date.now() + "-" + Math.random().toString(36).slice(2);
      const record = normalize(id, { topic, next: origin ? firstSteps[topic] : "" });
      if (origin) {
        links.set(id, origin);
        entries.set(id, { ...record, keep: false });
      }
      editing = record;
      message = "";
      return id;
    }

    function save(values) {
      if (!editing || editing.id !== values.id) return false;
      const prior = entries.get(values.id);
      const item = normalize(values.id, values);
      const keep = Boolean(write && values.keep);
      const needsWrite = keep || prior?.keep;
      const success = !needsWrite || persist(item.id, keep ? item : null);
      entries.set(item.id, { ...item, keep: success ? keep : Boolean(prior?.keep) });
      editing = null;
      message = success ? (keep ? "已存到此瀏覽器。" : "已記下，這次開著頁面時可以查看。") :
        "這次已記下。瀏覽器無法更新存檔，請到資料與隱私再試。";
      return success;
    }

    function remove(id) {
      const item = entries.get(id);
      if (!item) return false;
      if (item.keep && !persist(id, null)) {
        message = "瀏覽器無法移除此筆存檔。";
        return false;
      }
      entries.delete(id);
      links.delete(id);
      if (editing?.id === id) editing = null;
      message = "已移除這件追蹤。";
      return true;
    }

    return {
      start, save, remove,
      edit(id) { editing = entries.get(id) ?? null; message = ""; },
      cancel() { editing = null; message = ""; },
      clear() { entries.clear(); links.clear(); editing = null; message = ""; return write?.(storageKey, null) ?? true; },
      count: () => [...entries.values()].filter(item => !item.done).length,
      reminders: () => [...entries.values()].filter(item => !item.done && item.date).map(item => ({ id: "followup-" + item.id, date: item.date, label: "Bridge 求助追蹤" })),
      entries: () => [...entries.values()].sort((a, b) => Number(a.done) - Number(b.done) || (a.date || "9999").localeCompare(b.date || "9999")),
      link: id => links.get(id),
      detach(origin) {
        for (const [id, linked] of links) if (linked === origin) links.delete(id);
      },
      get editing() { return editing; }, get message() { return message; }, canKeep: Boolean(write),
    };
  }

  function editor(item, canKeep) {
    const choices = Object.entries(topics).map(([key, label]) => `<option value="${key}"${item.topic === key ? " selected" : ""}>${label}</option>`).join("");
    return `<form class="panel follow-editor" data-form="followup" data-id="${item.id}">
      <h3>記下這件事</h3>
      <div class="field-grid"><label>這件事的名稱<input name="title" id="follow-title" maxlength="${limit.title}" value="${esc(item.title)}"></label>
        <label>想處理的事<select name="topic">${choices}</select></label></div>
      <label>承辦怎麼回覆（選填）<textarea name="reply" id="follow-reply" rows="2" maxlength="${limit.reply}" placeholder="例如：學校請我先交繳費單。">${esc(item.reply)}</textarea></label>
      <div class="field-grid"><label>下一步（選填）<input name="next" maxlength="${limit.next}" value="${esc(item.next)}" placeholder="例如：先交繳費單，再回覆學校。"></label>
        <label>我記下的期限（選填）<input type="date" name="date" value="${item.date}"></label></div>
      <label class="check-line"><input type="checkbox" name="done"${item.done ? " checked" : ""}> 這件事已完成</label>
      ${canKeep ? `<label class="check-line"><input type="checkbox" name="keep" aria-describedby="follow-privacy"${item.keep ? " checked" : ""}> 下次開啟時，在這台裝置保留這筆追蹤</label>` : ""}
      <p id="follow-privacy" class="quiet-help">${canKeep ? "共用裝置請保持未勾選。" : "示範時只保留在本次頁面。"}避免記下姓名、身分證字號或敏感家況。</p>
      <div class="actions"><button class="button primary" type="submit">儲存這筆追蹤</button><button class="button text" type="button" data-follow="cancel">取消</button></div>
    </form>`;
  }

  function card(item, origin) {
    const days = BridgeRules.dayGap(item.date);
    const dateText = days < 0 ? "日期已過，可向窗口確認後續處理" : days === 0 ? "今天" : days + " 天後";
    return `<article class="panel follow-card">
      <div class="follow-card-head"><div><p class="route-label">${topics[item.topic]}</p><h3 id="follow-${item.id}" tabindex="-1">${esc(item.title)}</h3></div>
        <span>${item.done ? "已完成" : item.keep ? "已存此裝置" : "本次頁面"}</span></div>
      <p><strong>下一步</strong>｜${item.next ? esc(item.next) : "可以先聯絡窗口，再記下要做什麼。"}</p>
      ${item.date ? `<p><strong>期限</strong>｜<time datetime="${item.date}">${item.date}</time>${item.done ? "" : `（${dateText}）`}</p>` : ""}
      ${item.reply ? `<p class="follow-reply">承辦回覆（我記下）｜${esc(item.reply)}</p>` : ""}
      <div class="actions"><button type="button" class="button secondary" data-follow="edit" data-id="${item.id}">記錄或更新回覆</button>
        <a class="button text" href="#today${item.topic === "other" ? "" : "-" + item.topic}">找對應窗口</a>
        ${origin ? `<button type="button" class="button text" data-follow="proof" data-id="${item.id}">回到這次舉證</button>` : ""}
        <button type="button" class="button text" data-follow="remove" data-id="${item.id}" aria-label="移除 ${esc(item.title)} 的追蹤">移除</button></div>
    </article>`;
  }

  function view(model) {
    const editing = model.editing;
    const entries = model.entries();
    return `<section class="followups" aria-labelledby="followups-title"><div class="section-heading">
      <h2 id="followups-title" tabindex="-1">我接下來要做的事</h2><p>記下承辦回覆和下一步，下次接著處理。</p></div>
      <p id="followup-status" class="quiet-help" role="status">${esc(model.message)}</p>
      ${editing ? editor(editing, model.canKeep) : `<button id="follow-start" class="button ${entries.length ? "secondary" : "primary"}" type="button" data-follow="start">新增一件求助追蹤</button>`}
      ${entries.filter(item => item.id !== editing?.id).map(item => card(item, model.link(item.id))).join("")}
    </section>`;
  }

  globalThis.BridgeFollowup = { create, view };
})();
