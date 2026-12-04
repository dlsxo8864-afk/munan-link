import { readAsset, readCatalog } from "./private.js";

const main = document.getElementById("main");
const nav = document.getElementById("nav");
const tabLabels = { preview:"영상 검수", sources:"원작 소재", inbox:"받은 릴스", screen: "영상 시사", picks:"제작 추천", boards: "제작 콘티", cast: "출연 동물" };
const assetPromises = new Map();
let catalog;
let active = "sources";
let selected;
let reviewItems = [];
let releaseQuickPlayer;

let previousHash = location.hash;

function node(tag, cls, text) {
  const element = document.createElement(tag);
  if (cls) element.className = cls;
  if (text !== undefined && text !== null) element.textContent = String(text);
  return element;
}

function asset(id) {
  if (!assetPromises.has(id)) {
    const promise = Promise.resolve().then(() => readAsset(id)).catch((error) => {
      assetPromises.delete(id);
      throw error;
    });
    assetPromises.set(id, promise);
  }
  return assetPromises.get(id);
}

function photo(id, alt = "") {
  const img = node("img");
  img.alt = alt;
  img.decoding = "async";
  if (id) asset(id).then((url) => { img.src = url; }).catch(() => { img.hidden = true; });
  else img.hidden = true;
  return img;
}

function finished() {
  return catalog.episodes.filter((ep) => ep.video);
}

function reviewPlaylist() {
  const playable = new Map();
  for (const row of catalog.inbox || []) {
    if (!row.preview?.asset) continue;
    const clip = row.preview, id = "reel:"+row.id;
    playable.set(id, {id, title:row.title, asset:clip.asset, poster:clip.poster,
      seconds:clip.seconds, note:clip.note});
    const release = row.release_preview;
    if (release?.asset) {
      const id = "release:"+row.id;
      playable.set(id, {id, title:release.title, asset:release.asset, poster:release.poster,
        seconds:release.seconds, note:release.note});
    }
  }
  for (const ep of finished()) {
    const id = "episode:"+ep.id;
    playable.set(id, {id, title:ep.title, asset:ep.video, poster:ep.poster,
      seconds:ep.seconds, note:ep.review_note || reviewState(ep)});
  }
  const order = new Set([...(catalog.quick_order || []), ...playable.keys()]);
  return [...order].filter(id => playable.has(id)).map(id => ({
    ...playable.get(id), editorial:catalog.editorial?.[id]
  }));
}

function reviewUrl(fields) {
  const url = new URL(location.href);
  const key = new URLSearchParams(url.hash.slice(1)).get("k");
  url.hash = new URLSearchParams({k:key, ...fields}).toString();
  return url;
}
function quickLink(id) {
  return reviewUrl({t:"preview", clip:id}).href;
}
function navigate(url) {
  if (url.hash !== location.hash) history.pushState(null, "", url.hash);
  selectFromHash();
  render();
  window.scrollTo(0,0);
}
function openQuick(id) {
  navigate(reviewUrl({t:"preview", clip:id}));
}
function quickReview() {
  const params = new URLSearchParams(location.hash.slice(1));
  let id = params.get("clip");
  if (id === null && params.has("reel")) id = "reel:"+params.get("reel");
  if (id === null && params.has("v")) id = "episode:"+params.get("v");
  if (id === null) id = reviewItems[0]?.id;
  const host = node("section");
  main.append(host);
  releaseQuickPlayer = NextCutQuickReview.mount(host, {
    items:reviewItems, selectedId:id, resolveAsset:asset, onSelect:openQuick, makeLink:quickLink,
    openDetail:clip => {
      const [type, value] = clip.split(":");
      navigate(reviewUrl(type === "episode" ? {t:"screen", v:value} : {t:"inbox", reel:value, details:"1"}));
    }
  });
}
function reviewState(ep) {
  const value = ep.fidelity_summary;
  if (value?.status === "confirmed") return "완성 · 사람 검수 통과";
  if (value?.status === "revision") return "시안 · 수정 필요";
  if (value?.status === "awaiting_human") return "시안 · 사람 검수 대기";
  return ep.replay?.length ? "시안 · 원작 대조 전" : "초기 자유 각색 시안";
}

function heading(label, counter) {
  const wrap = node("div", "heading");
  wrap.append(node("h1", "", label), node("span", "count", counter));
  return wrap;
}

function observedAt(value) {
  const time = new Date(value);
  if (!value || Number.isNaN(time.getTime())) return "시각 미제공";
  return new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Seoul",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(time) + " KST";
}
function sourceLink(url, title) {
  if (url) {
    try {
      const external = new URL(url);
      if (external.protocol === "https:" || external.protocol === "http:") {
        const link = node("a", "", title);
        link.href = external.href;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        return link;
      }
    } catch { /* An incomplete source remains readable as text. */ }
  }
  return node("span", "", title);
}

function storyboard(ep) {
  const beats = node("dl", "beats");
  if (ep.plan_timing) {
    const item = node("div"), timing = ep.plan_timing;
    item.append(node("dt", "", ep.video ? "재제작 계획" : "제작 계획"),
      node("dd", "", timing.seconds+"초 · 원작 "+timing.start+"–"+timing.end+"초"));
    beats.append(item);
  }
  for (const [field, label] of [["hook", "첫 장면"], ["setup", "기대"], ["payoff", "반전"]]) {
    if (!ep[field]) continue;
    const item = node("div");
    item.append(node("dt", "", label), node("dd", "", ep[field]));
    beats.append(item);
  }
  if (ep.source_title || ep.source_url) {
    const item = node("div");
    const detail = node("dd");
    detail.append(sourceLink(ep.source_url, ep.source_title || "원작 열기"));
    item.append(node("dt", "", "원작"), detail);
    beats.append(item);
  }
  return beats;
}

function choose(id) {
  if (selected?.id === id && active === "screen") return;
  const ep = finished().find((row) => row.id === id);
  if (!ep) return;
  const params = new URLSearchParams(location.hash.slice(1));
  params.set("v", id);
  params.delete("r");
  params.set("t", "screen");
  params.delete("b"); params.delete("p"); params.delete("clip"); params.delete("reel"); params.delete("details"); params.delete("batch");
  const hash = "#" + params.toString();
  if (location.hash !== hash) history.pushState(null, "", hash);
  previousHash = location.hash;
  selected = ep;
  active = "screen";
  render();
  main.querySelector('.reel[aria-pressed="true"]')?.focus({preventScroll:true});
}

function playlist(rows) {
  const wrap = node("div", "reels");
  wrap.setAttribute("role", "group");
  wrap.setAttribute("aria-label", "재생할 영상 선택");
  for (const ep of rows) {
    const button = node("button", "reel");
    button.type = "button";
    button.dataset.id = ep.id;
    button.setAttribute("aria-pressed", String(ep.id === selected.id));
    const thumbnail = node("span", "reel-img");
    thumbnail.append(photo(ep.poster));
    button.append(thumbnail, node("span", "reel-title", ep.title));
    button.onclick = () => choose(ep.id);
    wrap.append(button);
  }
  return wrap;
}

function videoPlayer(ep) {
  const holder = node("section", "player");
  holder.setAttribute("aria-label", ep.title + " 재생");
  const video = node("video");
  video.controls = true;
  video.playsInline = true;
  video.setAttribute("playsinline", "");
  video.preload = "metadata";
  video.dataset.id = ep.id;
  video.setAttribute("aria-label", ep.title);
  if (ep.poster) asset(ep.poster).then((url) => { video.poster = url; }).catch(() => {});
  const caption = node("div", "player-caption");
  const title = node("div");
  title.append(node("h2", "", ep.title));
  const seconds = Number(ep.seconds);
  const details = [Number.isFinite(seconds) && seconds > 0 ? "기존 시안 "+seconds.toLocaleString("ko-KR",{maximumFractionDigits:2})+"초" : "", ...(ep.cast || [])];
  title.append(node("p", "", details.filter(Boolean).join(" · ")));
  title.append(node("p", "review-status", reviewState(ep)));
  const download = node("a", "download", "MP4 저장 ↓");
  download.setAttribute("aria-disabled", "true");
  download.download = String(ep.title || "다음 컷") + ".mp4";
  caption.append(title, download);
  const status = node("p", "media-msg", "영상 파일을 불러오는 중입니다…");
  status.setAttribute("role", "status");
  holder.append(video, caption, status);
  if (ep.comparison?.asset) {
    const loadComparison = () => {
      const hint = node("p","media-msg","비교할 원작 영상을 여는 중입니다…");
      holder.append(hint);
      asset(ep.comparison.asset).then(url => {
        if (!holder.isConnected) return;
        window.NextCutCompare.attach(video, url, ep.comparison.segments, ep.comparison.label);
        hint.remove();
      }).catch(() => {
        if (!holder.isConnected) return;
        hint.textContent = "원작 비교 영상을 받지 못했습니다. ";
        const retry = node("button","btn","다시 불러오기");
        retry.onclick = () => { hint.remove(); loadComparison(); };
        hint.append(retry);
      });
    };
    loadComparison();
  }
  video.addEventListener("error", () => {
    status.hidden = false;
    status.textContent = "이 브라우저에서 재생이 중단됐습니다. MP4 저장으로 파일을 열 수 있습니다.";
  });
  asset(ep.video).then((url) => {
    if (!holder.isConnected) return;
    video.src = url;
    download.href = url;
    download.removeAttribute("aria-disabled");
    status.hidden = true;
  }).catch(() => {
    if (!holder.isConnected) return;
    status.textContent = "영상 파일을 불러오지 못했습니다. 연결을 확인한 뒤 ";
    const retry = node("button", "btn", "다시 불러오기");
    retry.onclick = render;
    status.append(retry);
  });
  return holder;
}

function screenings() {
  const rows = finished();
  main.append(heading(tabLabels.screen, rows.length + "편"));
  if (catalog.production_picks?.rows?.length) {
    const choice=node("button","btn","제작 추천 순위 보기");
    choice.onclick=()=>nav.querySelector('[data-tab="picks"]').click();
    main.append(choice);
  }
  const match=catalog.storyboards?.find(board=>NextCutBoards.matchesEpisode(board,selected));
  if (match) {
    const entry=node("button","btn picture-entry","무료 콘티 그림 · 원작과 비교");
    entry.type="button";
    entry.onclick=() => {
      setPictureHash(match.id,1,true);
      active="boards"; render();
      main.querySelector(".picture-board select")?.focus();
    };
    main.append(entry);
  }
  if (!rows.length) {
    main.append(node("p", "notice", "아직 등록된 시안이 없습니다. PC 제작실에서 시안을 만든 뒤 동기화하면 이곳에서 재생할 수 있습니다."));
    return;
  }
  const layout = node("div", "screen");
  const notes = node("div", "notes");
  if (selected.replay?.length) notes.append(compareSource(selected));
  else {
    const note = node("article","card");
    note.append(node("h2","","초기 자유 각색 시안"), sourceLink(selected.source_url,selected.source_title || "사람 원본 보기 ↗"));
    if (selected.fidelity_summary) addReviewSummary(note,selected);
    notes.append(note);
  }
  if (selected.review_note) {
    const review = node("article", "card review");
    review.append(node("h3", "", "검수 메모"), node("p", "", selected.review_note));
    notes.append(review);
  }
  const board = node("details", "card");
  board.append(node("summary", "", "이 영상의 콘티와 원작"), storyboard(selected));
  if (selected.caption) board.append(node("p", "secondary", selected.caption));
  notes.append(board);
  const remakes = rows.filter(ep => ep.replay?.length);
  const earlier = rows.filter(ep => !ep.replay?.length);
  const choices = node("div","choices");
  if (remakes.length) choices.append(playlist(remakes));
  if (remakes.length && earlier.length) {
    const archive = node("details","archive");
    archive.open = !selected.replay?.length;
    archive.append(node("summary","","초기 자유 각색 " + earlier.length + "편"), playlist(earlier));
    choices.append(archive);
  } else if (earlier.length) choices.append(playlist(earlier));
  layout.append(choices, videoPlayer(selected), notes);
  main.append(layout);
}

function addReviewSummary(panel, ep) {
  const summary = ep.fidelity_summary;
  if (summary) {
    panel.append(node("p","review-status", reviewState(ep) + " · 사람 확인 " + Number(summary.match_count || 0) + "/5"));
    if (summary.scores) {
      const labels = {action:"행동",order:"순서",timing:"박자",payoff:"반전",framing:"구도"};
      const scores = Object.entries(labels).filter(([k]) => Number.isFinite(summary.scores[k]));
      if (scores.length) panel.append(node("p","secondary","AI 점수 · " + scores.map(([k,label]) => label + " " + summary.scores[k]).join(" · ")));
    }
  }
}
function compareSource(ep) {
  const panel = node("article", "card compare");
  panel.append(node("h2","","사람 원작과 대조"));
  addReviewSummary(panel,ep);
  const metadata = [ep.source_channel];
  if (Number.isFinite(ep.source_views)) metadata.push(ep.source_views.toLocaleString("ko-KR")+"회");
  if (ep.source_observed) metadata.push(observedAt(ep.source_observed)+" 관측");
  panel.append(node("p","secondary",metadata.filter(Boolean).join(" · ")));
  if (Number.isFinite(ep.source_end))
    panel.append(node("p","secondary",(ep.video ? "기존 시안과 비교하는 원작 구간 " : "재연할 원작 구간 ") + ep.source_start + "–" + ep.source_end + "초"));
  const anchor = sourceLink(ep.source_url, ep.source_title + " ↗");
  panel.append(anchor);
  const id = /^https:\/\/www\.youtube\.com\/shorts\/([\w-]{11})(?:[/?#]|$)/.exec(ep.source_url || "")?.[1];
  if (id && !ep.comparison?.asset) {
    const load = node("button","btn","원본 장면 재생");
    load.type = "button";
    load.onclick = () => {
      const player = document.createElement("iframe");
      player.title = "사람 원작 · " + ep.source_title;
      player.referrerPolicy = "strict-origin";
      player.allow = "autoplay; encrypted-media; picture-in-picture";
      player.allowFullscreen = true;
      player.src = "https://www.youtube-nocookie.com/embed/" + id + "?playsinline=1&autoplay=1&start=" + Math.floor(ep.source_start || 0);
      load.replaceWith(player);
    };
    panel.append(load);
  }
  const list = node("ol","replay-beats");
  for (const beat of ep.replay) {
    const item = node("li");
    item.append(node("strong","", "원본 " + Number(beat.at).toLocaleString("ko-KR") + "초 · " + beat.who),
                node("p","",beat.action),node("p","secondary",(beat.names?.join("·") || "동물 재연")+" · "+beat.performance));
    list.append(item);
  }
  const details = node("details","beat-detail");
  details.append(node("summary","","원본 전체 동작과 동물 콘티 대조"),list);
  panel.append(details);
  return panel;
}

function setPictureHash(id,step,push=false) {
  const params=new URLSearchParams(location.hash.slice(1));
  params.delete("r"); params.delete("t");
  params.delete("clip"); params.delete("reel"); params.delete("details"); params.delete("batch");
  params.set("b",id); params.set("p",String(step));
  previousHash="#"+params.toString();
  if (location.hash!==previousHash) history[push ? "pushState" : "replaceState"](null,"",previousHash);
}
function picks() {
  main.append(heading("제작 추천 순위",(catalog.production_picks?.rows?.length || 0)+"편"));
  const list=node("section"); main.append(list);
  NextCutPicks.mount(list,catalog.production_picks,catalog.storyboards || [],{resolve:asset,
    open:id=>{setPictureHash(id,1,true); active="boards"; render(); window.scrollTo(0,0);}});
}
function boards() {
  main.append(heading(tabLabels.boards, catalog.storyboards?.length ? "그림 "+catalog.storyboards.length+"편" : catalog.episodes.length + "편"));
  if (catalog.production_picks?.rows?.length) {
    const back=node("button","btn","제작 추천 순위로"); back.onclick=()=>nav.querySelector('[data-tab="picks"]').click();
    main.append(back);
  }
  if (catalog.storyboards?.length) {
    const host=node("section");
    host.setAttribute("aria-label","무료 콘티 그림");
    main.append(host);
    const params=new URLSearchParams(location.hash.slice(1));
    const film=board=>finished().find(ep=>ep.replay?.length && NextCutBoards.matchesEpisode(board,ep));
    NextCutBoards.mount(host,catalog.storyboards,{boardId:params.get("b"),step:Number(params.get("p")),
                        resolve:asset,onChange:setPictureHash,hasVideo:board=>Boolean(film(board)),
                        play:board=>{ const ep=film(board); if(ep) openQuick("episode:"+ep.id); }});
    if (catalog.episodes.length) main.append(node("h2","","회차별 제작 콘티"));
  }
  const cards = node("div", "cards");
  if (!catalog.episodes.length) cards.append(node("p","notice","등록된 콘티가 없습니다. PC 제작실에서 원작과 배역을 고른 뒤 콘티를 만들어 주세요."));
  for (const ep of catalog.episodes) {
    const article = node("article", "card");
    article.append(node("span", "meta", ep.video ? reviewState(ep) : "제작 준비"), node("h2", "", ep.title));
    const detail = node("details");
    detail.append(node("summary", "secondary", "콘티 펼치기"), storyboard(ep));
    article.append(detail);
    if (ep.video) {
      const btn = node("button", "btn", "영상 보기");
      btn.type = "button";
      btn.onclick = () => openQuick("episode:"+ep.id);
      article.append(btn);
    }
    cards.append(article);
  }
  main.append(cards);
}

function cast() {
  main.append(heading(tabLabels.cast, catalog.cast.length + "마리"));
  const cards = node("div", "animals");
  if (!catalog.cast.length) cards.append(node("p","notice","등록된 동물이 없습니다. PC 제작실의 배역 화면에서 동물 사진을 등록하세요."));
  for (const actor of catalog.cast) {
    const article = node("article", "card animal");
    const copy = node("div");
    copy.append(node("span", "meta", actor.species), node("h2", "", actor.name), node("p", "", actor.trait));
    article.append(photo(actor.image, actor.name), copy);
    cards.append(article);
  }
  main.append(cards);
}

function sources() {
  const host=node("div");
  main.append(host);
  NextCutOriginals.mount(host,{
    sources:catalog.sources, boards:catalog.storyboards || [],
    films:finished().filter(ep=>ep.replay?.length), resolve:asset,
    watch:ep=>{ choose(ep.id); window.scrollTo(0,0); },
    compare:board=>{ setPictureHash(board.id,1,true); active="boards"; render(); window.scrollTo(0,0); }
  });
}

function render() {
  if (releaseQuickPlayer) {
    releaseQuickPlayer();
    releaseQuickPlayer = null;
  }
  NextCutOriginals.unmount();
  main.querySelectorAll("video").forEach(video=>video.pause());
  main.replaceChildren();
  for (const button of nav.querySelectorAll("button")) {
    if (button.dataset.tab === active) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  }
  if (active==="preview") {
    quickReview();
  } else if (active==="inbox") {
    const host=node("section"); main.append(host);
    const params=new URLSearchParams(location.hash.slice(1));
    NextCutReels.mount(host,catalog.inbox || [],[],catalog.inbox_remaining,asset,params.get("reel"),params.get("batch"),batch=>{
      params.delete("reel"); params.delete("details");
      if (batch) params.set("batch",batch); else params.delete("batch");
      previousHash="#"+params.toString();
      if (location.hash!==previousHash) history.pushState(null,"",previousHash);
    }, {previewLink:id=>quickLink("reel:"+id)});
  } else ({ screen: screenings, picks, boards, cast, sources })[active]();
  document.title = tabLabels[active] + " · 다음 컷";
}

function buildNav() {
  nav.replaceChildren();
  for (const [tab, label] of Object.entries(tabLabels)) {
    const btn = node("button", "tab", label);
    btn.type = "button";
    btn.dataset.tab = tab;
    btn.onclick = () => {
      if (active !== tab) {
        const fields={t:tab};
        if (tab==="picks") fields.r="1";
        if (tab==="screen" && selected) fields.v=selected.id;
        navigate(reviewUrl(fields));
      }
    };
    nav.append(btn);
  }
  nav.hidden = false;
}

function selectFromHash() {
  const rows = finished();
  const params = new URLSearchParams(location.hash.slice(1));
  const requested = params.get("v");
  selected = rows.find((ep) => ep.id === requested) || rows.find((ep) => ep.replay?.length) || rows[0];
  const tab=params.get("t");
  const reel = params.get("reel");
  const row = reel && catalog.inbox?.find(item=>item.id===reel);
  const directReel = tab==="inbox" && reel && (!row || row.retired_preview || (params.get("details")!=="1" && row.preview?.asset));
  const unavailableScreen = tab==="screen" && requested && !rows.some(ep=>ep.id===requested);
  if (tab==="preview" || directReel || unavailableScreen) active="preview";
  else if (catalog.storyboards?.some(b=>b.id===params.get("b"))) active="boards";
  else if (params.get("r")==="1") active="picks";
  else if (Object.hasOwn(tabLabels, tab)) active=tab;
  else if (!tab && params.has("batch")) active="inbox";
  else active="preview";
  previousHash = location.hash;
}

document.getElementById("skip").onclick = (event) => {
  event.preventDefault();
  main.focus();
};
window.addEventListener("hashchange", () => {
  if (previousHash === location.hash) return;
  const oldKey = new URLSearchParams(previousHash.slice(1)).get("k");
  const newKey = new URLSearchParams(location.hash.slice(1)).get("k");
  if (oldKey !== newKey) { location.reload(); return; }
  if (!catalog) return;
  selectFromHash();
  render();
});

async function init() {
  try {
    catalog = await readCatalog();
    reviewItems = reviewPlaylist();
    selectFromHash();
    buildNav();
    render();
    main.dataset.state = "ready";
  } catch {
    catalog = null;
    nav.hidden = true;
    const warning = node("div", "notice");
    warning.id = "lock-message";
    warning.setAttribute("role", "alert");
    warning.append(node("strong", "", "검수 링크를 열 수 없습니다."), node("p", "", "받으신 검수 링크 전체를 다시 열어 주세요. 인터넷 연결도 확인해 주세요."));
    const retry = node("button", "btn", "다시 시도");
    retry.onclick = () => location.reload();
    warning.append(retry);
    main.replaceChildren(warning);
    main.dataset.state = "locked";
  }
}
init();
