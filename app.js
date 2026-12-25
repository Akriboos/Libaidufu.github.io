"use strict";

const POETS = {
  libai: {
    key: "libai",
    name: "李白",
    file: "李白.csv",
    fallbackKey: "libai",
    years: "701 — 762",
    role: "诗仙",
    era: "盛唐 · 浪漫主义",
    image: "images/李白.jpg",
    alt: "梁楷所作李白行吟图，李白侧身仰首、宽袖而行",
    quote: "“仰天大笑出门去，我辈岂是蓬蒿人。”",
    description: "以月为友，以酒为歌，以山河为万里诗笺。此处将散落的诗句重新编次，循诗名与编号，进入李白纵横天地、恣意飞扬的文字世界。",
    caption: "梁楷《李白行吟图》",
    captionSide: "天生我材必有用",
    watermark: "白",
    defaultPoem: "1405"
  },
  dufu: {
    key: "dufu",
    name: "杜甫",
    file: "杜甫.csv",
    fallbackKey: "dufu",
    years: "712 — 770",
    role: "诗圣",
    era: "盛唐转衰 · 现实主义",
    image: "images/杜甫.jpg",
    alt: "传统木刻杜甫画像，杜甫手持书卷立于山石之间",
    quote: "“会当凌绝顶，一览众山小。”",
    description: "心中有家国，笔底见苍生。此处依诗名、诗号与句序重整杜甫诗卷，在沉郁顿挫之间，读见个人行旅，也读见一个时代的呼吸与重量。",
    caption: "杜甫传统木刻画像",
    captionSide: "安得广厦千万间",
    watermark: "甫",
    defaultPoem: "21976"
  }
};

const state = {
  poets: {},
  pairs: null,
  activePage: "libai",
  loaded: false
};

const numberFormat = new Intl.NumberFormat("zh-CN");
let fallbackPromise;
let toastTimer;

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

function formatNumber(value) {
  return numberFormat.format(value);
}

function scoreText(score) {
  return `${(score / 100).toFixed(2)}%`;
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  const source = String(text).replace(/^\uFEFF/, "");
  for (let index = 0; index < source.length; index++) {
    const character = source[index];
    if (quoted) {
      if (character === '"' && source[index + 1] === '"') {
        field += '"';
        index++;
      } else if (character === '"') {
        quoted = false;
      } else {
        field += character;
      }
    } else if (character === '"' && field === "") {
      quoted = true;
    } else if (character === ",") {
      row.push(field);
      field = "";
    } else if (character === "\n") {
      row.push(field.replace(/\r$/, ""));
      if (row.some(value => value !== "")) rows.push(row);
      row = [];
      field = "";
    } else {
      field += character;
    }
  }
  if (field || row.length) {
    row.push(field.replace(/\r$/, ""));
    if (row.some(value => value !== "")) rows.push(row);
  }
  return rows;
}

function ensureFallback() {
  if (window.LIDU_FALLBACK) return Promise.resolve();
  if (fallbackPromise) return fallbackPromise;
  fallbackPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "data/fallback.js";
    script.onload = resolve;
    script.onerror = () => reject(new Error("离线数据文件加载失败"));
    document.head.appendChild(script);
  });
  return fallbackPromise;
}

async function loadCsv(file, fallbackKey) {
  if (location.protocol !== "file:") {
    try {
      const response = await fetch(`data/${encodeURIComponent(file)}`);
      if (response.ok) return await response.text();
    } catch (error) {
      console.info("正在切换至内置数据副本。", error);
    }
  }
  await ensureFallback();
  if (!window.LIDU_FALLBACK || !window.LIDU_FALLBACK[fallbackKey]) {
    throw new Error(`无法读取 ${file}`);
  }
  return window.LIDU_FALLBACK[fallbackKey];
}

function poetTemplate(config) {
  return `
    <div class="poet-hero">
      <span class="hero-watermark" aria-hidden="true">${config.watermark}</span>
      <div class="poet-intro">
        <p class="poet-kicker">${config.years} · ${config.era}</p>
        <h1 class="poet-title"><span>${config.name}</span><small class="title-badge">${config.role}</small></h1>
        <p class="hero-quote">${config.quote}</p>
        <p class="hero-description">${config.description}</p>
        <div class="hero-stats" id="${config.key}-hero-stats"></div>
      </div>
      <figure class="portrait-card">
        <div class="portrait-frame"><img src="${config.image}" alt="${config.alt}"></div>
        <span class="portrait-seal" aria-hidden="true">${config.role}</span>
        <figcaption class="portrait-caption"><span>${config.caption}</span><span aria-hidden="true">${config.captionSide}</span></figcaption>
      </figure>
    </div>

    <section class="content-section" aria-labelledby="${config.key}-explorer-title">
      <div class="section-heading">
        <div><p class="eyebrow">POEM EXPLORER · 诗卷复原</p><h2 id="${config.key}-explorer-title">循句读诗，重现篇章</h2></div>
        <p class="section-note">点击左侧诗目，即可依据第四列位置编号复原整诗。诗句索引中的每一行也可反向定位到原诗。</p>
      </div>
      <div class="poem-explorer">
        <aside class="poem-catalog">
          <div class="panel-header">
            <div class="panel-title"><h3>诗作目录</h3><span id="${config.key}-catalog-count"></span></div>
            <label class="search-box"><span class="sr-only" hidden>搜索诗作</span><input id="${config.key}-catalog-search" class="search-input" type="search" placeholder="检索诗名或诗歌编号" autocomplete="off"></label>
          </div>
          <div id="${config.key}-poem-list" class="poem-list"></div>
        </aside>
        <article id="${config.key}-poem-sheet" class="poem-sheet"></article>
      </div>
    </section>

    <section class="content-section data-panel" aria-labelledby="${config.key}-index-title">
      <div class="section-heading">
        <div><p class="eyebrow">VERSE INDEX · 原始数据</p><h2 id="${config.key}-index-title">诗句索引</h2></div>
        <p class="section-note">完整呈现 CSV 四列：诗名、诗句、诗歌编号、原始位置编号。位置编号从 0 开始。</p>
      </div>
      <div class="data-toolbar">
        <div class="toolbar-search"><input id="${config.key}-table-search" class="text-input" type="search" placeholder="搜索诗名、诗句、诗歌编号或位置编号" aria-label="搜索${config.name}诗句索引" autocomplete="off"></div>
        <select id="${config.key}-page-size" class="select-input" aria-label="每页显示条数"><option value="20">每页 20 条</option><option value="50">每页 50 条</option><option value="100">每页 100 条</option></select>
        <button class="export-button" type="button" data-export-poet="${config.key}">导出当前筛选 CSV</button>
        <span id="${config.key}-result-count" class="result-count"></span>
      </div>
      <div class="table-wrap">
        <table class="data-table poet-table">
          <colgroup><col style="width:24%"><col style="width:39%"><col style="width:12%"><col style="width:13%"><col style="width:12%"></colgroup>
          <thead><tr><th scope="col">诗名</th><th scope="col">诗中诗句</th><th scope="col">诗歌编号</th><th scope="col">位置编号</th><th scope="col">整诗定位</th></tr></thead>
          <tbody id="${config.key}-table-body"></tbody>
        </table>
      </div>
      <div id="${config.key}-pagination" class="pagination"></div>
    </section>`;
}

function pairsTemplate() {
  return `
    <div class="pairs-hero">
      <div>
        <p class="poet-kicker">CROSS-POET RESONANCE · 词向量相似度</p>
        <h1 class="pairs-title">千年诗心<br><span>字字相逢</span></h1>
        <p class="pairs-description">当李白的明月遇见杜甫的江山，诗意便在数据中遥相呼应。第七列相似度原始值按 0—10000 记录，页面换算为百分比呈现；所有筛选结果均可导出，原始数值不被改写。</p>
      </div>
      <div class="pair-portraits" aria-label="李白与杜甫画像">
        <figure class="pair-portrait"><img src="${POETS.libai.image}" alt="李白画像"><figcaption>李白</figcaption></figure>
        <span class="pair-link" aria-hidden="true">和</span>
        <figure class="pair-portrait"><img src="${POETS.dufu.image}" alt="杜甫画像"><figcaption>杜甫</figcaption></figure>
      </div>
    </div>
    <div id="pair-stats" class="pair-stats"></div>

    <section class="content-section" aria-labelledby="insight-title">
      <div class="section-heading">
        <div><p class="eyebrow">DATA PANORAMA · 相似全景</p><h2 id="insight-title">看见诗意的距离</h2></div>
        <p class="section-note">分布图统计全部匹配记录；点击高分诗句卡片，可展开双方完整诗章并高亮相近诗句。</p>
      </div>
      <div class="insight-grid">
        <article class="insight-card"><h3>相似度分布</h3><p class="insight-subtitle">横轴为相似度区间，纵轴为匹配记录数；100% 计入最右区间。</p><div id="similarity-histogram" class="histogram"></div><div id="similarity-labels" class="hist-labels"></div></article>
        <article class="insight-card"><h3>相似之巅</h3><p class="insight-subtitle">按第七列原始值降序排列，点击任意一组进入双诗对照。</p><div id="top-matches" class="top-matches"></div></article>
      </div>
    </section>

    <section class="content-section data-panel" aria-labelledby="pairs-index-title">
      <div class="section-heading">
        <div><p class="eyebrow">PARALLEL VERSES · 双诗对照</p><h2 id="pairs-index-title">相似诗句全集</h2></div>
        <p class="section-note">完整呈现十一列原始数据。第八、九列对应李白诗号与句序，第十、十一列对应杜甫诗号与句序。</p>
      </div>
      <div class="data-toolbar pair-controls">
        <div class="toolbar-search"><input id="pair-search" class="text-input" type="search" placeholder="搜索诗人、诗名、诗句或编号" aria-label="搜索相似诗句" autocomplete="off"></div>
        <div class="range-control"><label for="score-range">最低相似度</label><input id="score-range" type="range" min="7000" max="10000" step="100" value="7000"><output id="score-output" for="score-range">70.00%</output></div>
        <select id="pair-sort" class="select-input" aria-label="相似诗句排序"><option value="score-desc">相似度从高到低</option><option value="score-asc">相似度从低到高</option><option value="li-title">按李白诗名</option><option value="du-title">按杜甫诗名</option></select>
        <select id="pair-page-size" class="select-input" aria-label="每页显示条数"><option value="20">每页 20 条</option><option value="50">每页 50 条</option><option value="100">每页 100 条</option></select>
        <button id="export-pairs" class="export-button" type="button">导出筛选 CSV</button>
        <span id="pair-result-count" class="result-count"></span>
      </div>
      <div class="table-wrap">
        <table class="data-table pairs-table">
          <colgroup><col style="width:6%"><col style="width:12%"><col style="width:13%"><col style="width:6%"><col style="width:12%"><col style="width:13%"><col style="width:10%"><col style="width:7%"><col style="width:6%"><col style="width:7%"><col style="width:6%"><col style="width:6%"></colgroup>
          <thead><tr><th>李白·诗人</th><th>李白·诗歌</th><th>李白·诗中诗句</th><th>杜甫·诗人</th><th>杜甫·诗歌</th><th>杜甫·诗中诗句</th><th>相似度 / 原值</th><th>李白诗号</th><th>李白句序</th><th>杜甫诗号</th><th>杜甫句序</th><th>双诗对照</th></tr></thead>
          <tbody id="pair-table-body"></tbody>
        </table>
      </div>
      <div id="pair-pagination" class="pagination"></div>
    </section>`;
}

function buildShell() {
  document.getElementById("page-libai").innerHTML = poetTemplate(POETS.libai);
  document.getElementById("page-dufu").innerHTML = poetTemplate(POETS.dufu);
  document.getElementById("page-pairs").innerHTML = pairsTemplate();
}

function setActivePage(page) {
  if (!["libai", "dufu", "pairs"].includes(page)) page = "libai";
  state.activePage = page;
  document.querySelectorAll(".page").forEach(section => section.classList.toggle("active", section.dataset.page === page));
  document.querySelectorAll(".nav-item").forEach(button => {
    const active = button.dataset.page === page;
    button.classList.toggle("active", active);
    if (active) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  });
  const titles = { libai: "李白诗卷", dufu: "杜甫诗卷", pairs: "双诗回响" };
  document.title = `${titles[page]} · 李杜诗境回响`;
}

function navigate(page) {
  if (location.hash === `#${page}`) setActivePage(page);
  else location.hash = page;
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function bindGlobalEvents() {
  document.querySelectorAll(".nav-item").forEach(button => button.addEventListener("click", () => navigate(button.dataset.page)));
  window.addEventListener("hashchange", () => {
    setActivePage(location.hash.slice(1));
    window.scrollTo(0, 0);
  });
  const dialog = document.getElementById("pair-dialog");
  dialog.addEventListener("click", event => {
    if (event.target === dialog || event.target.closest("[data-close-dialog]")) dialog.close();
  });
}

function initPoet(config, csvText) {
  const rows = parseCsv(csvText).map((row, index) => ({
    title: row[0] || "",
    verse: row[1] || "",
    poemId: String(row[2] || ""),
    position: Number(row[3]),
    index
  }));
  const poems = new Map();
  rows.forEach(row => {
    if (!poems.has(row.poemId)) poems.set(row.poemId, { id: row.poemId, title: row.title, verses: [] });
    poems.get(row.poemId).verses.push({ verse: row.verse, position: row.position, index: row.index });
  });
  poems.forEach(poem => poem.verses.sort((a, b) => a.position - b.position || a.index - b.index));
  const poetState = {
    config,
    rows,
    poems,
    poemList: Array.from(poems.values()),
    selectedId: poems.has(config.defaultPoem) ? config.defaultPoem : (poems.keys().next().value || ""),
    catalogQuery: "",
    tableQuery: "",
    filteredRows: rows,
    tablePage: 1,
    pageSize: 20
  };
  state.poets[config.key] = poetState;
  renderPoetStats(poetState);
  renderCatalog(poetState);
  renderPoemSheet(poetState);
  renderPoetTable(poetState);
  bindPoetEvents(poetState);
}

function renderPoetStats(poetState) {
  const longest = Math.max(...poetState.poemList.map(poem => poem.verses.length));
  document.getElementById(`${poetState.config.key}-hero-stats`).innerHTML = `
    <div class="hero-stat"><strong>${formatNumber(poetState.poemList.length)}</strong><span>首诗 · 完整编目</span></div>
    <div class="hero-stat"><strong>${formatNumber(poetState.rows.length)}</strong><span>诗句 · 原始记录</span></div>
    <div class="hero-stat"><strong>${formatNumber(longest)}</strong><span>句 · 最长诗章</span></div>`;
}

function renderCatalog(poetState) {
  const key = poetState.config.key;
  const query = poetState.catalogQuery.trim().toLocaleLowerCase("zh-CN");
  const filtered = query ? poetState.poemList.filter(poem => `${poem.title} ${poem.id}`.toLocaleLowerCase("zh-CN").includes(query)) : poetState.poemList;
  document.getElementById(`${key}-catalog-count`).textContent = `${formatNumber(filtered.length)} 首`;
  document.getElementById(`${key}-poem-list`).innerHTML = filtered.length ? filtered.map(poem => `
    <button class="poem-list-item${poem.id === poetState.selectedId ? " active" : ""}" type="button" data-poem-id="${escapeHTML(poem.id)}" title="${escapeHTML(poem.title)}">
      <span class="poem-name">${escapeHTML(poem.title)}</span><span class="poem-meta">${poem.verses.length} 句 · #${escapeHTML(poem.id)}</span>
    </button>`).join("") : `<div class="empty-state">未找到相符诗目</div>`;
}

function renderPoemSheet(poetState, highlightPosition = null) {
  const key = poetState.config.key;
  const poem = poetState.poems.get(poetState.selectedId);
  const container = document.getElementById(`${key}-poem-sheet`);
  if (!poem) {
    container.innerHTML = `<div class="empty-state">请选择一首诗</div>`;
    return;
  }
  container.innerHTML = `
    <div class="sheet-top">
      <div><span class="sheet-id">POEM NO. ${escapeHTML(poem.id)}</span><h3 class="sheet-title">${escapeHTML(poem.title)}</h3><p class="sheet-subtitle">${poetState.config.name} · 共 ${poem.verses.length} 句 · 依原始位置编号排序</p></div>
      <button class="icon-button" type="button" data-copy-poem="${key}">复制整诗</button>
    </div>
    <div class="verse-grid">${poem.verses.map(row => `
      <div id="${key}-verse-${row.position}" class="verse-row${Number(highlightPosition) === row.position ? " highlight" : ""}">
        <span class="verse-number">${String(row.position + 1).padStart(2, "0")}</span><p class="verse-text">${escapeHTML(row.verse)}</p>
      </div>`).join("")}</div>`;
  if (highlightPosition !== null) {
    requestAnimationFrame(() => {
      const target = document.getElementById(`${key}-verse-${highlightPosition}`);
      const scroller = container.querySelector(".verse-grid");
      if (target && scroller) scroller.scrollTop = Math.max(0, target.offsetTop - scroller.clientHeight / 2);
    });
  }
}

function selectPoem(poetState, poemId, highlightPosition = null, scroll = false) {
  if (!poetState.poems.has(String(poemId))) return;
  poetState.selectedId = String(poemId);
  renderCatalog(poetState);
  renderPoemSheet(poetState, highlightPosition);
  if (scroll) {
    document.getElementById(`${poetState.config.key}-explorer-title`).scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

function paginationHTML(kind, key, current, totalPages, totalItems, pageSize) {
  const start = totalItems ? (current - 1) * pageSize + 1 : 0;
  const end = Math.min(current * pageSize, totalItems);
  const pages = [];
  if (totalPages <= 7) {
    for (let page = 1; page <= totalPages; page++) pages.push(page);
  } else {
    const candidates = [1, current - 1, current, current + 1, totalPages];
    [...new Set(candidates.filter(page => page >= 1 && page <= totalPages))].sort((a, b) => a - b).forEach((page, index, array) => {
      if (index && page - array[index - 1] > 1) pages.push("…");
      pages.push(page);
    });
  }
  const attributes = `data-pagination="${kind}"${key ? ` data-poet="${key}"` : ""}`;
  return `<span class="page-info">显示 ${formatNumber(start)}—${formatNumber(end)} 条，共 ${formatNumber(totalItems)} 条</span>
    <div class="page-buttons"><button class="page-button" type="button" ${attributes} data-page-target="${current - 1}" ${current <= 1 ? "disabled" : ""}>上一页</button>
    ${pages.map(page => page === "…" ? `<span class="page-info">…</span>` : `<button class="page-button${page === current ? " current" : ""}" type="button" ${attributes} data-page-target="${page}" aria-label="第 ${page} 页">${page}</button>`).join("")}
    <button class="page-button" type="button" ${attributes} data-page-target="${current + 1}" ${current >= totalPages ? "disabled" : ""}>下一页</button></div>`;
}

function renderPoetTable(poetState) {
  const key = poetState.config.key;
  const totalPages = Math.max(1, Math.ceil(poetState.filteredRows.length / poetState.pageSize));
  poetState.tablePage = Math.min(Math.max(1, poetState.tablePage), totalPages);
  const start = (poetState.tablePage - 1) * poetState.pageSize;
  const pageRows = poetState.filteredRows.slice(start, start + poetState.pageSize);
  document.getElementById(`${key}-result-count`).textContent = `共 ${formatNumber(poetState.filteredRows.length)} 句`;
  document.getElementById(`${key}-table-body`).innerHTML = pageRows.length ? pageRows.map(row => `
    <tr><td class="title-cell" title="${escapeHTML(row.title)}">${escapeHTML(row.title)}</td><td class="verse-cell">${escapeHTML(row.verse)}</td><td class="numeric">#${escapeHTML(row.poemId)}</td><td><span class="raw-tag" title="原始位置编号；即第 ${row.position + 1} 句">${row.position}</span></td><td><button class="row-action" type="button" data-view-poem="${escapeHTML(row.poemId)}" data-position="${row.position}">查看全诗</button></td></tr>`).join("") : `<tr><td colspan="5"><div class="empty-state">未找到相符诗句</div></td></tr>`;
  document.getElementById(`${key}-pagination`).innerHTML = paginationHTML("poet", key, poetState.tablePage, totalPages, poetState.filteredRows.length, poetState.pageSize);
}

function filterPoetTable(poetState) {
  const query = poetState.tableQuery.trim().toLocaleLowerCase("zh-CN");
  poetState.filteredRows = query ? poetState.rows.filter(row => `${row.title} ${row.verse} ${row.poemId} ${row.position}`.toLocaleLowerCase("zh-CN").includes(query)) : poetState.rows;
  poetState.tablePage = 1;
  renderPoetTable(poetState);
}

function bindPoetEvents(poetState) {
  const key = poetState.config.key;
  const section = document.getElementById(`page-${key}`);
  document.getElementById(`${key}-catalog-search`).addEventListener("input", event => {
    poetState.catalogQuery = event.target.value;
    renderCatalog(poetState);
  });
  document.getElementById(`${key}-table-search`).addEventListener("input", event => {
    poetState.tableQuery = event.target.value;
    filterPoetTable(poetState);
  });
  document.getElementById(`${key}-page-size`).addEventListener("change", event => {
    poetState.pageSize = Number(event.target.value);
    poetState.tablePage = 1;
    renderPoetTable(poetState);
  });
  section.addEventListener("click", event => {
    const poemButton = event.target.closest("[data-poem-id]");
    const viewButton = event.target.closest("[data-view-poem]");
    const copyButton = event.target.closest("[data-copy-poem]");
    const pageButton = event.target.closest('[data-pagination="poet"]');
    if (poemButton) selectPoem(poetState, poemButton.dataset.poemId);
    if (viewButton) selectPoem(poetState, viewButton.dataset.viewPoem, Number(viewButton.dataset.position), true);
    if (copyButton) copyPoem(poetState);
    if (pageButton && !pageButton.disabled) {
      poetState.tablePage = Number(pageButton.dataset.pageTarget);
      renderPoetTable(poetState);
      document.getElementById(`${key}-index-title`).scrollIntoView({ behavior: "smooth", block: "start" });
    }
  });
}

function initPairs(csvText) {
  const rows = parseCsv(csvText).map((row, index) => ({
    liPoet: row[0] || "", liTitle: row[1] || "", liVerse: row[2] || "",
    duPoet: row[3] || "", duTitle: row[4] || "", duVerse: row[5] || "",
    score: Number(row[6]), liId: String(row[7] || ""), liPosition: Number(row[8]),
    duId: String(row[9] || ""), duPosition: Number(row[10]), index
  }));
  state.pairs = { rows, filteredRows: rows.slice(), query: "", minimum: 7000, sort: "score-desc", page: 1, pageSize: 20 };
  renderPairStats();
  renderHistogram();
  renderTopMatches();
  applyPairFilters();
  bindPairEvents();
}

function renderPairStats() {
  const rows = state.pairs.rows;
  const total = rows.reduce((sum, row) => sum + row.score, 0);
  const average = rows.length ? total / rows.length : 0;
  const strong = rows.filter(row => row.score >= 9000).length;
  const exact = rows.filter(row => row.score === 10000).length;
  document.getElementById("pair-stats").innerHTML = `
    <div class="pair-stat"><strong>${formatNumber(rows.length)}</strong><span>组 · 相似诗句记录</span></div>
    <div class="pair-stat"><strong>${scoreText(average)}</strong><span>平均词向量相似度</span></div>
    <div class="pair-stat"><strong>${formatNumber(strong)}</strong><span>组 · 相似度不低于 90%</span></div>
    <div class="pair-stat"><strong>${formatNumber(exact)}</strong><span>组 · 相似度达到 100%</span></div>`;
}

function renderHistogram() {
  const bins = [
    { min: 7000, max: 7500, label: "70—75%" }, { min: 7500, max: 8000, label: "75—80%" },
    { min: 8000, max: 8500, label: "80—85%" }, { min: 8500, max: 9000, label: "85—90%" },
    { min: 9000, max: 9500, label: "90—95%" }, { min: 9500, max: 10001, label: "95—100%" }
  ];
  bins.forEach(bin => { bin.count = state.pairs.rows.filter(row => row.score >= bin.min && row.score < bin.max).length; });
  const maximum = Math.max(...bins.map(bin => bin.count), 1);
  document.getElementById("similarity-histogram").innerHTML = bins.map(bin => `
    <div class="hist-column" title="${bin.label}：${formatNumber(bin.count)} 组"><span class="hist-value">${formatNumber(bin.count)}</span><i class="hist-bar" style="height:${Math.max(3, Math.round(bin.count / maximum * 135))}px"></i></div>`).join("");
  document.getElementById("similarity-labels").innerHTML = bins.map(bin => `<span>${bin.label}</span>`).join("");
}

function renderTopMatches() {
  const topRows = state.pairs.rows.slice().sort((a, b) => b.score - a.score || a.index - b.index).slice(0, 3);
  document.getElementById("top-matches").innerHTML = topRows.map(row => `
    <button class="match-card" type="button" data-pair-index="${row.index}"><span class="match-score">${scoreText(row.score)}</span><span class="match-verses"><p>李白 · ${escapeHTML(row.liVerse)}</p><p>杜甫 · ${escapeHTML(row.duVerse)}</p><small>${escapeHTML(row.liTitle)} × ${escapeHTML(row.duTitle)}</small></span></button>`).join("");
}

function applyPairFilters() {
  const pairState = state.pairs;
  const query = pairState.query.trim().toLocaleLowerCase("zh-CN");
  const filtered = pairState.rows.filter(row => {
    if (row.score < pairState.minimum) return false;
    if (!query) return true;
    return `${row.liPoet} ${row.liTitle} ${row.liVerse} ${row.duPoet} ${row.duTitle} ${row.duVerse} ${row.score} ${row.liId} ${row.liPosition} ${row.duId} ${row.duPosition}`.toLocaleLowerCase("zh-CN").includes(query);
  });
  const collator = new Intl.Collator("zh-CN");
  filtered.sort((a, b) => {
    if (pairState.sort === "score-asc") return a.score - b.score || a.index - b.index;
    if (pairState.sort === "li-title") return collator.compare(a.liTitle, b.liTitle) || b.score - a.score;
    if (pairState.sort === "du-title") return collator.compare(a.duTitle, b.duTitle) || b.score - a.score;
    return b.score - a.score || a.index - b.index;
  });
  pairState.filteredRows = filtered;
  pairState.page = 1;
  renderPairTable();
}

function renderPairTable() {
  const pairState = state.pairs;
  const totalPages = Math.max(1, Math.ceil(pairState.filteredRows.length / pairState.pageSize));
  pairState.page = Math.min(Math.max(1, pairState.page), totalPages);
  const start = (pairState.page - 1) * pairState.pageSize;
  const pageRows = pairState.filteredRows.slice(start, start + pairState.pageSize);
  document.getElementById("pair-result-count").textContent = `共 ${formatNumber(pairState.filteredRows.length)} 组`;
  document.getElementById("pair-table-body").innerHTML = pageRows.length ? pageRows.map(row => `
    <tr><td><span class="poet-label">${escapeHTML(row.liPoet)}</span></td><td class="title-cell" title="${escapeHTML(row.liTitle)}">${escapeHTML(row.liTitle)}</td><td class="verse-cell">${escapeHTML(row.liVerse)}</td><td><span class="poet-label dufu">${escapeHTML(row.duPoet)}</span></td><td class="title-cell" title="${escapeHTML(row.duTitle)}">${escapeHTML(row.duTitle)}</td><td class="verse-cell">${escapeHTML(row.duVerse)}</td><td class="similarity-cell"><div class="similarity-value"><strong>${scoreText(row.score)}</strong><small>${row.score}</small></div><div class="similarity-track"><i style="width:${Math.max(0, Math.min(100, row.score / 100))}%"></i></div></td><td><span class="raw-tag">#${escapeHTML(row.liId)}</span></td><td><span class="raw-tag" title="第 ${row.liPosition + 1} 句">${row.liPosition}</span></td><td><span class="raw-tag">#${escapeHTML(row.duId)}</span></td><td><span class="raw-tag" title="第 ${row.duPosition + 1} 句">${row.duPosition}</span></td><td><button class="row-action" type="button" data-pair-index="${row.index}">展开对照</button></td></tr>`).join("") : `<tr><td colspan="12"><div class="empty-state">当前条件下没有相似诗句</div></td></tr>`;
  document.getElementById("pair-pagination").innerHTML = paginationHTML("pairs", "", pairState.page, totalPages, pairState.filteredRows.length, pairState.pageSize);
}

function bindPairEvents() {
  const section = document.getElementById("page-pairs");
  document.getElementById("pair-search").addEventListener("input", event => {
    state.pairs.query = event.target.value;
    applyPairFilters();
  });
  document.getElementById("score-range").addEventListener("input", event => {
    state.pairs.minimum = Number(event.target.value);
    document.getElementById("score-output").textContent = scoreText(state.pairs.minimum);
    applyPairFilters();
  });
  document.getElementById("pair-sort").addEventListener("change", event => {
    state.pairs.sort = event.target.value;
    applyPairFilters();
  });
  document.getElementById("pair-page-size").addEventListener("change", event => {
    state.pairs.pageSize = Number(event.target.value);
    state.pairs.page = 1;
    renderPairTable();
  });
  document.getElementById("export-pairs").addEventListener("click", exportPairs);
  section.addEventListener("click", event => {
    const pairButton = event.target.closest("[data-pair-index]");
    const pageButton = event.target.closest('[data-pagination="pairs"]');
    if (pairButton) openPairDialog(Number(pairButton.dataset.pairIndex));
    if (pageButton && !pageButton.disabled) {
      state.pairs.page = Number(pageButton.dataset.pageTarget);
      renderPairTable();
      document.getElementById("pairs-index-title").scrollIntoView({ behavior: "smooth", block: "start" });
    }
  });
}

function dialogPoemHTML(poetKey, poemId, fallbackTitle, fallbackVerse, highlightPosition) {
  const poetState = state.poets[poetKey];
  const poem = poetState.poems.get(poemId);
  const title = poem ? poem.title : fallbackTitle;
  const verses = poem ? poem.verses : [{ verse: fallbackVerse, position: highlightPosition }];
  return `<article class="dialog-poem"><div class="dialog-poem-head"><span>${poetState.config.name} · ${poetState.config.role}</span><h3>${escapeHTML(title)}</h3><small>诗歌编号 #${escapeHTML(poemId)} · 高亮原始句序 ${highlightPosition}</small></div><div class="dialog-verses">${verses.map(row => `<div class="dialog-verse${row.position === highlightPosition ? " highlight" : ""}"><span>${String(row.position + 1).padStart(2, "0")}</span><p>${escapeHTML(row.verse)}</p></div>`).join("")}</div></article>`;
}

function openPairDialog(index) {
  const row = state.pairs.rows[index];
  if (!row) return;
  const dialog = document.getElementById("pair-dialog");
  document.getElementById("dialog-content").innerHTML = `
    <div class="dialog-header"><div><p class="eyebrow">PARALLEL READING · 双诗对照</p><h2 id="dialog-title">两句相近，两卷相映</h2></div><span class="dialog-score">${scoreText(row.score)}</span><button class="dialog-close" type="button" data-close-dialog aria-label="关闭对照">×</button></div>
    <div class="dialog-poems">${dialogPoemHTML("libai", row.liId, row.liTitle, row.liVerse, row.liPosition)}${dialogPoemHTML("dufu", row.duId, row.duTitle, row.duVerse, row.duPosition)}</div>
    <p class="dialog-note">相似度原始值 ${row.score}；李白句序 ${row.liPosition}，杜甫句序 ${row.duPosition}。句序均保留 CSV 的 0 起始编号，左侧数字为便于阅读的第几句序号。</p>`;
  dialog.showModal();
  requestAnimationFrame(() => dialog.querySelectorAll(".dialog-verses").forEach(container => {
    const highlight = container.querySelector(".highlight");
    if (highlight) container.scrollTop = Math.max(0, highlight.offsetTop - container.clientHeight / 2);
  }));
}

function csvCell(value) {
  const text = String(value ?? "");
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function downloadCsv(filename, headers, rows) {
  const content = [headers, ...rows].map(row => row.map(csvCell).join(",")).join("\r\n");
  const blob = new Blob(["\uFEFF", content], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast(`已导出 ${formatNumber(rows.length)} 条记录`);
}

function exportPoet(key) {
  const poetState = state.poets[key];
  const rows = poetState.filteredRows.map(row => [row.title, row.verse, row.poemId, row.position]);
  downloadCsv(`${poetState.config.name}-筛选诗句.csv`, ["诗名", "诗中诗句", "诗歌编号", "位置编号"], rows);
}

function exportPairs() {
  const rows = state.pairs.filteredRows.map(row => [row.liPoet, row.liTitle, row.liVerse, row.duPoet, row.duTitle, row.duVerse, row.score, row.liId, row.liPosition, row.duId, row.duPosition]);
  downloadCsv("李白-杜甫-筛选相似诗句.csv", ["李白诗人", "李白诗歌", "李白诗句", "杜甫诗人", "杜甫诗歌", "杜甫诗句", "相似度原值", "李白诗号", "李白句序", "杜甫诗号", "杜甫句序"], rows);
}

function fallbackCopy(text) {
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();
  document.execCommand("copy");
  textarea.remove();
}

async function copyPoem(poetState) {
  const poem = poetState.poems.get(poetState.selectedId);
  if (!poem) return;
  const text = `${poem.title}\n${poetState.config.name}\n\n${poem.verses.map(row => row.verse).join("\n")}`;
  try {
    if (navigator.clipboard && window.isSecureContext) await navigator.clipboard.writeText(text);
    else fallbackCopy(text);
    showToast(`已复制《${poem.title}》全诗`);
  } catch (error) {
    showToast("复制未成功，请手动选择诗句");
  }
}

function showToast(message) {
  const toast = document.getElementById("toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2600);
}

async function init() {
  buildShell();
  bindGlobalEvents();
  setActivePage(location.hash.slice(1));
  document.querySelectorAll("[data-export-poet]").forEach(button => button.addEventListener("click", () => exportPoet(button.dataset.exportPoet)));
  try {
    document.getElementById("loader-detail").textContent = location.protocol === "file:" ? "使用内置 CSV 副本，无需联网" : "正在读取三份 CSV 原始文件";
    const [libaiText, dufuText, pairsText] = await Promise.all([
      loadCsv(POETS.libai.file, POETS.libai.fallbackKey),
      loadCsv(POETS.dufu.file, POETS.dufu.fallbackKey),
      loadCsv("李白-杜甫.csv", "pairs")
    ]);
    initPoet(POETS.libai, libaiText);
    initPoet(POETS.dufu, dufuText);
    initPairs(pairsText);
    state.loaded = true;
    document.getElementById("data-status").textContent = `${location.protocol === "file:" ? "离线内置数据" : "CSV 实时读取"} · ${formatNumber(state.poets.libai.rows.length + state.poets.dufu.rows.length + state.pairs.rows.length)} 条记录已载入`;
    document.getElementById("loader").classList.add("hidden");
  } catch (error) {
    console.error(error);
    const loader = document.getElementById("loader");
    loader.classList.add("error");
    loader.querySelector("p").textContent = "诗卷未能展开";
    document.getElementById("loader-detail").textContent = `${error.message}。请确认 index.html、data 与 images 文件夹保持在一起。`;
    const retry = document.createElement("button");
    retry.className = "outline-button";
    retry.type = "button";
    retry.textContent = "重新读取";
    retry.style.marginTop = "20px";
    retry.addEventListener("click", () => location.reload());
    loader.appendChild(retry);
  }
}

init();
