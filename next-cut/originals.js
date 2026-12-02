(() => {
  "use strict";
  const titles = {
    "ldSVhw1Nv50":"한 바퀴 돌 때마다 바뀌는 드레스", "xegBdXXTCo0":"손바닥 정원 안으로 걸어 들어간 남자",
    "2ONo4fpnhII":"흰옷에 얼룩이 묻자 둘이 옷을 바꿨다", "by0Hc7KxSag":"토스트는 왜 매번 탈까?",
    "RdQDxoQf2GQ":"장난감을 다 치우고 겨우 누웠는데", "kiCDKZLSlTI":"던진 볼링공이 둥실 떠올랐다",
    "-BptlQ0ohuE":"부스러기까지 치웠다고 생각한 아들", "AWdXMX8BjEE":"흰옷과 흰 소파에 남은 빨간 손자국",
    "OXfD4YIQ0aE":"전자레인지가 돌 동안 집을 다 치웠는데", "wCS2x3NtAjA":"앉는 순간 발밑으로 미끄러져 온 의자",
    "i_NUbu_WC3U":"팬 위의 달걀이 사라진 순간", "Fwby7vUBXzQ":"침대에서 몰래 과자를 먹은 흔적",
    "stPz9yDqjfI":"종이 한 장에 사과를 올리는 법", "j4-bL6MYQY8":"빈 침대에서 얼굴이 불쑥",
    "vlSOLwPIKNc":"흰옷에 물 한 방울 안 튀기는 법", "TeOHydt__Hc":"사탕을 받자 꼬마를 옆구리에 끼고 떠났다",
    "c7CH4XlWlBk":"넘어지는 스탠드를 아무렇지 않게 받는 사람", "DmP-HJ-B3PA":"안대를 내리면 끝날 일이었다",
    "9SfDEQ7m0kA":"열쇠 숨긴 돌은 대체 어느 돌일까?", "vkZZiWFC_oQ":"벤치에서 일어나지 않고 옆자리로",
    "NOf47c048hM":"영화 속 손이 관객의 팝콘까지", "O4Eu-e53oOE":"러그의 무늬 속으로 사라진 두 사람",
    "8WauozQQZrU":"옆사람은 눈동자만 움직였다", "C1Cn6mRxst0":"그림에서 빠져나온 피크닉",
    "FY5tGKhGyvI":"폰 보던 아빠와 아기, 동시에 자는 척", "UNepVSnH-eM":"가짜 도넛을 건넸다가 얼굴로 받은 접시"
  };
  const title = s => titles[s.id] || s.title.replace(/\uFFFC/g,"").trim();
  const el = (tag, cls, value) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (value != null) n.textContent = value;
    return n;
  };
  function button(label, run, cls) {
    const b=el("button",cls,label); b.type="button"; b.onclick=run; return b;
  }
  function original(s, label) {
    const a=el("a","oc-link",label); a.href=s.url; a.target="_blank"; a.rel="noopener noreferrer"; return a;
  }
  const views = n => Number(n).toLocaleString("ko-KR")+"회";
  const kst = s => new Intl.DateTimeFormat("ko-KR",{timeZone:"Asia/Seoul",dateStyle:"short",timeStyle:"short"}).format(new Date(s));
  const loaders=new WeakMap();
  const observer=new IntersectionObserver(entries=>{
    for (const entry of entries) if (entry.isIntersecting) {
      observer.unobserve(entry.target);
      loaders.get(entry.target)?.();
      loaders.delete(entry.target);
    }
  },{rootMargin:"260px"});
  function image(key, alt, ctx, lazy=false) {
    const img=el("img"); img.alt=alt; img.decoding="async";
    if (lazy) img.loading="lazy";
    if (!key) return img;
    const load=()=>Promise.resolve().then(()=>ctx.resolve(key)).then(url=>{ img.src=url; })
      .catch(()=>{ img.alt=alt+" · 불러오지 못함"; });
    if (lazy) { loaders.set(img,load); observer.observe(img); }
    else load();
    return img;
  }
  function entryActions(row,ctx) {
    const actions=el("div","oc-actions");
    if (row.film) actions.append(button("재연 영상 보기",()=>ctx.watch(row.film),"oc-primary"));
    if (row.board) actions.append(button("콘티 비교",()=>ctx.compare(row.board),"oc-button"));
    if (ctx.cast) actions.append(button("이 원작 배역 고르기",()=>ctx.cast(row.s.id),"oc-button"));
    return actions;
  }
  function feature(row,ctx) {
    const {s,board}=row;
    const section=el("section","oc-feature"), copy=el("div","oc-feature-copy");
    copy.append(el("p","oc-kicker","사람 원작과 동물 재연"),el("h1","",title(s)),
      el("p","oc-credit",s.channel+"  ·  "+views(s.views)),el("p","oc-intro",s.payoff || s.human_review?.payoff));
    copy.append(entryActions(row,ctx),original(s,"사람 원본 쇼츠 열기 ↗"));
    const stage=el("div","oc-stage"), pair=el("div","oc-pair"), controls=el("div","oc-beats");
    controls.setAttribute("aria-label","비교할 장면");
    const caption=el("p","oc-scene"); caption.setAttribute("aria-live","polite");
    const beats=board.beats, reveal=beats.findIndex(b=>b.at===board.payoff_at);
    const end=reveal>0 ? reveal : beats.length-1;
    const steps=[...new Set([0,Math.round(end/2),end])];
    function show(index) {
      const beat=beats[index];
      pair.replaceChildren();
      for (const [label,key,alt] of [["사람 원작",beat.source,beat.action],["동물 AI 콘티",beat.image,beat.performance]]) {
        const f=el("figure");
        f.append(image(key,alt || label,ctx),el("figcaption","",label)); pair.append(f);
      }
      for (const b of controls.children) b.setAttribute("aria-pressed",String(Number(b.dataset.index)===index));
      caption.textContent=beat.at+"초 · "+beat.action;
    }
    steps.forEach((index,i)=>{
      const label=i===0?"시작":index===end?"반전":"동작";
      const b=button(label+" "+beats[index].at+"초",()=>show(index)); b.dataset.index=index; controls.append(b);
    });
    show(0); stage.append(pair,controls,caption); section.append(copy,stage); return section;
  }
  function card(row,ctx) {
    const {s}=row, article=el("article","oc-card"); article.dataset.original=s.id;
    const cover=original(s,""); cover.className="oc-cover"; cover.setAttribute("aria-label",title(s)+" · 원본 보기");
    if (s.source_cover || s.source_frames) cover.append(image(s.source_cover || s.source_frames,title(s),ctx,true));
    else cover.append(el("span","","원본 쇼츠 열기 ↗"));
    const body=el("div","oc-card-body"), heading=el("h3"); heading.append(original(s,title(s)));
    body.append(el("small","oc-credit",s.channel+"  ·  "+views(s.views)),heading,el("p","oc-payoff",s.payoff || s.human_review?.payoff));
    const detail=el("details","oc-detail"); detail.append(el("summary","","원작 근거와 각색"));
    if (s.source_frames) detail.append(image(s.source_frames,"원본의 세 시점",ctx,true));
    detail.append(el("p","",s.title.replace(/\uFFFC/g,"")),el("small","oc-credit",views(s.views)+" · "+kst(s.observed_at)+" KST 관측"));
    if (s.selection?.animal_hook) detail.append(el("p","","동물 재연 · "+s.selection.animal_hook));
    body.append(detail,entryActions(row,ctx)); article.append(cover,body); return article;
  }
  let lastFilter="all";
  function mount(host,ctx) {
    const rows=ctx.sources.filter(s=>s.eligible && s.url==="https://www.youtube.com/shorts/"+s.id).map(s=>{
      const film=ctx.films.find(f=>f.source_id===s.id);
      const boards=ctx.boards.filter(b=>b.source_id===s.id && b.beats?.length);
      const board=boards.find(b=>film && NextCutBoards.matchesEpisode(b,film)) || boards[0];
      return {s,board,film};
    }).sort((a,b)=>b.s.views-a.s.views);
    host.classList.add("oc-library"); host.replaceChildren();
    const spotlight=rows.find(r=>r.s.id==="FY5tGKhGyvI" && r.board && r.film) || rows.find(r=>r.board && r.film) || rows.find(r=>r.board);
    if (spotlight) host.append(feature(spotlight,ctx));
    const top=el("div","oc-shelf-head"), heading=el(spotlight?"h2":"h1","","사람 원작 라이브러리");
    const filters=el("div","oc-filters"), list=el("div","oc-grid");
    const groups=[["all","전체",rows],["board","콘티 있음",rows.filter(r=>r.board)],["film","영상 있음",rows.filter(r=>r.film)]];
    function filter(key) {
      lastFilter=key;
      for (const b of filters.children) b.setAttribute("aria-pressed",String(b.dataset.kind===key));
      const group=groups.find(g=>g[0]===key)[2];
      observer.disconnect();
      list.replaceChildren(...group.map(row=>card(row,ctx)));
      if (!group.length) list.append(el("p","oc-empty","이 조건에 맞는 원작이 아직 없습니다."));
    }
    for (const [key,label,items] of groups) {
      const b=button(label+" "+items.length,()=>filter(key)); b.dataset.kind=key; filters.append(b);
    }
    top.append(heading,filters); host.append(top,list); filter(lastFilter);
  }
  window.NextCutOriginals={mount,title,unmount:()=>observer.disconnect()};
})();
