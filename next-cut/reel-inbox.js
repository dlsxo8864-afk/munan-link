(() => {
  "use strict";
  const labels = {shared:"공유한 링크", ready:"영상화 준비", hold:"확인 대기", reference:"연출 참고"};
  const intakeLabels = {pending_analysis:"분석 대기", pending_resolution:"원문 주소 확인 대기", analyzing:"원작 분석 중",
    analyzed:"원작 분석 결과", needs_review:"원문 확인 필요"};
  const seconds = value=>value.toLocaleString("ko-KR",{maximumFractionDigits:2})+"초";
  const node = (tag, text, cls) => {
    const element = document.createElement(tag);
    if (text != null) element.textContent = text;
    if (cls) element.className = cls;
    return element;
  };
  function link(text,url,download=false) {
    const a=node("a",text);
    a.href=url;
    if (download) a.download="";
    else { a.target="_blank"; a.rel="noopener noreferrer"; }
    return a;
  }
  function previewPlayer(item, resolveAsset, previewLink) {
    const section=node("section",null,"inbox-preview");
    const clip=item.preview;
    const play=node("button","동물 시안 재생 · "+Number(clip.seconds.toFixed(1))+"초","oc-button");
    play.type="button";
    const video=node("video");
    video.controls=true;
    video.playsInline=true;
    video.hidden=true;
    video.setAttribute("aria-label",item.title+" 동물 시안");
    const error=node("p");
    error.setAttribute("role","status");
    error.hidden=true;
    const failed=()=>{
      video.hidden=true;
      play.hidden=false;
      play.disabled=false;
      play.textContent="시안 다시 열기";
      error.textContent="영상을 불러오지 못했습니다. 연결을 확인한 뒤 다시 열어 주세요.";
      error.hidden=false;
    };
    video.onerror=failed;
    play.onclick=async()=>{
      const group=section.closest(".inbox-grid");
      group.dataset.requestedPreview=item.id;
      play.disabled=true;
      play.textContent="시안 불러오는 중";
      error.hidden=true;
      try {
        const url=clip.asset ? await resolveAsset(clip.asset) : clip.url;
        if (!section.isConnected) return;
        video.src=url;
        video.hidden=false;
        play.hidden=true;
        video.focus();
        if (group.dataset.requestedPreview!==item.id) return;
        await video.play().catch(e=>{
          if (e.name==="NotAllowedError") {
            error.textContent="영상 안의 재생 버튼을 누르면 소리와 함께 재생됩니다.";
            error.hidden=false;
          } else if (e.name!=="AbortError") failed();
        });
      } catch { failed(); }
    };
    video.onplay=()=>{ error.hidden=true; };
    section.append(play,video,error);
    const direct=previewLink?.(item.id);
    if (direct) {
      const anchor=link("검수 영상 바로보기",direct);
      anchor.className="oc-button";
      if (anchor.origin===location.origin) anchor.removeAttribute("target");
      section.append(anchor);
    }
    if (clip.note) section.append(node("p",clip.note));
    return section;
  }
  function card(item, portraits, remaining, resolveAsset, previewLink, retry) {
    const article=node("article",null,"inbox-card");
    const meta=node("div",null,"inbox-meta");
    const status=item.batch && item.status==="ready" ? "제작 대기 · 영상화 준비" : labels[item.status] || labels.hold;
    meta.append(node("strong",item.status==="shared" ? intakeLabels[item.intake_status] || labels.shared : item.preview ? "동물 시안 · 검수 중" : status));
    if (item.creator) meta.append(node("span",item.creator));
    const title=node("h2"); title.append(link(item.title || item.id,item.url));
    article.dataset.reel=item.id;
    article.append(meta,title);
    if (item.status==="shared") {
      if (item.received_at) article.append(node("p",new Date(item.received_at).toLocaleString("ko-KR",{timeZone:"Asia/Seoul"})+" 접수"));
      const report=item.analysis || {};
      if (report.human) {
        const human={yes:"사람이 직접 연기",no:"사람 연기 없음",unclear:"사람 연기 여부 불확실"};
        const silent={yes:"대사 없이 이해 가능",no:"대사에 의존",unclear:"대사 의존도 불확실"};
        article.append(node("p",[human[report.human],silent[report.silent]].filter(Boolean).join(" · ")));
        const list=node("ol");
        for (const beat of report.beats || []) list.append(node("li",beat.at+"초 · "+beat.who+" "+beat.action));
        article.append(list);
        if (report.payoff) article.append(node("p",(Number.isFinite(report.payoff_at) ? report.payoff_at+"초 · " : "")+"반전 — "+report.payoff));
      }
      if (item.reason) article.append(node("p",item.reason));
      if (retry && item.intake_status==="needs_review") {
        const button=node("button","원작 다시 확인","oc-button");
        button.type="button";
        button.onclick=()=>retry(item.id,button);
        article.append(button);
      }
      return article;
    }
    const planned=Number.isFinite(item.planned_seconds) && item.planned_seconds>0;
    const quoted=item.quote_status==="quoted" && Number.isFinite(item.credits) && item.credits>0;
    if (item.status==="ready" || planned) {
      const length=planned ? seconds(item.planned_seconds) : "미정";
      const cost=quoted ? item.credits.toLocaleString("ko-KR")+" 크레딧" : "미산정";
      article.append(node("p","권장 제작 길이 "+length+" · 예상 비용 "+cost));
      if (item.timing_note) article.append(node("p",item.timing_note));
      if (item.segments?.length) {
        const timeline=node("details");
        timeline.append(node("summary","제작 구간 "+item.segments.length+"개"));
        const parts=node("ol");
        for (const segment of item.segments) {
          parts.append(node("li","원작 "+seconds(segment.start)+" ~ "+seconds(segment.end)+" · 제작 "+seconds(segment.seconds)));
        }
        timeline.append(parts);
        article.append(timeline);
      }
    }
    if (item.preview) article.append(previewPlayer(item,resolveAsset,previewLink));
    if (Number.isFinite(item.likes) || Number.isFinite(item.views)) {
      const metrics=[];
      if (Number.isFinite(item.views)) metrics.push("조회수 "+item.views.toLocaleString("ko-KR")+"회");
      if (Number.isFinite(item.likes)) metrics.push("좋아요 "+item.likes.toLocaleString("ko-KR")+"개");
      if (item.observed_at) metrics.push(new Date(item.observed_at).toLocaleDateString("ko-KR",{timeZone:"Asia/Seoul"})+" 확인");
      article.append(node("p",metrics.join(" · ")));
    }
    if (item.reason) article.append(node("p",item.reason));
    if (item.beats?.length) {
      const moments=node("details"); moments.append(node("summary","관찰한 동작 "+item.beats.length+"개"));
      const list=node("ol");
      for (const beat of item.beats) {
        const times=Number.isFinite(beat.guide_at) ? "원작 "+beat.at+"초 → 가이드 "+beat.guide_at+"초" : beat.at+"초";
        list.append(node("li",times+" · "+beat.action));
      }
      moments.append(list); article.append(moments);
    }
    if (item.status!=="ready") return article;
    const materials=node("details"); materials.append(node("summary","배역 · 생성 지문 · 제작 자료"));
    const cast=node("ul");
    for (const animal of item.cast) {
      const li=node("li",[animal.name || animal.id,animal.role].filter(Boolean).join(" · "));
      const portrait=portraits.get(animal.id);
      if (portrait) li.append(" ",link("원화 받기",portrait,true));
      cast.append(li);
    }
    materials.append(cast);
    if (Number.isFinite(remaining) && quoted) {
      const shortfall=Math.round((item.credits-remaining)*100)/100;
      materials.append(node("p","프로젝트 잔여 "+remaining+" 크레딧 · "+
        (shortfall>0 ? "예상액 대비 "+shortfall+" 크레딧 부족" : "예상액 범위 안")));
    }
    const caption=node("label","Higgsfield 생성 지문");
    const prompt=node("textarea");
    prompt.rows=4; prompt.readOnly=true; prompt.value=item.prompt; caption.append(prompt);
    const copy=node("button","지문 복사","oc-button");
    const message=node("span"); message.setAttribute("role","status");
    copy.type="button";
    copy.onclick=async()=>{
      try { await navigator.clipboard.writeText(prompt.value); message.textContent="복사했습니다."; }
      catch { prompt.focus(); prompt.select(); message.textContent="선택한 지문을 복사하세요."; }
    };
    materials.append(caption,copy,message);
    if (item.guide_url) materials.append(link("모션 가이드 받기",item.guide_url,true));
    article.append(materials);
    if (item.pack_url) article.append(link("이 편의 제작 ZIP 받기",item.pack_url,true));
    return article;
  }
  function mount(host,items,cast=[],remaining=null,resolveAsset=null,selectedId=null,selectedBatch=null,onBatchChange=null,{previewLink,retry}={}) {
    host.className="reel-inbox";
    host.replaceChildren(node("h1","받은 릴스"));
    const portraits=new Map(cast.map(a=>[a.id,a.image_url]));
    const batches=new Map();
    for (const item of items) {
      if (!item.batch) continue;
      if (!batches.has(item.batch)) batches.set(item.batch,[]);
      batches.get(item.batch).push(item);
    }
    for (const batchItems of batches.values()) {
      batchItems.sort((a,b)=>(a.batch_order ?? Infinity)-(b.batch_order ?? Infinity));
    }
    const selected=items.find(item=>item.id===selectedId);
    let batch=!selected && batches.has(selectedBatch) ? selectedBatch : "";
    const scopes=node("div",null,"inbox-filters");
    scopes.setAttribute("role","group"); scopes.setAttribute("aria-label","접수 묶음");
    const filters=node("div",null,"inbox-filters"), list=node("div",null,"inbox-grid");
    filters.setAttribute("role","group"); filters.setAttribute("aria-label","제작 상태");
    list.addEventListener("play",event=>{
      list.dataset.requestedPreview=event.target.closest(".inbox-card").dataset.reel;
      list.querySelectorAll("video").forEach(video=>{ if (video!==event.target) video.pause(); });
    },true);
    const options=[["all","전체"],...Object.entries(labels)];
    function show(key,first=null) {
      const source=batch ? batches.get(batch) : items;
      for (const b of scopes.children) b.setAttribute("aria-pressed",String(b.dataset.batch===batch));
      for (const b of filters.children) {
        const state=b.dataset.status;
        const count=state==="all" ? source.length : source.filter(i=>i.status===state).length;
        const label=state==="ready" && batch ? "제작 대기" : b.dataset.label;
        b.textContent=label+" "+count;
        b.setAttribute("aria-pressed",String(state===key));
      }
      const rows=key==="all" ? source : source.filter(i=>i.status===key);
      const ordered=first ? [first,...rows.filter(item=>item!==first)] : rows;
      list.querySelectorAll("video").forEach(video=>video.pause());
      list.replaceChildren(...ordered.map(item=>card(item,portraits,remaining,resolveAsset,previewLink,retry)));
      if (!rows.length) list.append(node("p",key==="all" ? "아직 받은 릴스가 없습니다." : labels[key]+" 상태인 릴스가 없습니다."));
    }
    const defaultStatus=items.some(i=>i.status==="shared") ? "shared" : items.some(i=>i.status==="ready") ? "ready" : "all";
    if (batches.size) {
      for (const [id,rows] of [["",items],...batches]) {
        let label=id ? "추가 접수" : "전체 접수";
        if (id && batches.size>1) label+=" "+id.slice(6,10)+"."+id.slice(10,12)+"."+id.slice(12);
        const button=node("button",label+" "+rows.length);
        button.type="button"; button.dataset.batch=id;
        button.onclick=()=>{
          batch=id;
          show(batch ? "all" : defaultStatus);
          if (onBatchChange) onBatchChange(batch);
        };
        scopes.append(button);
      }
      host.append(scopes);
    }
    for (const [key,label] of options) {
      const button=node("button");
      button.type="button"; button.dataset.status=key; button.dataset.label=label;
      button.onclick=()=>show(key); filters.append(button);
    }
    host.append(filters,list);
    show(selected?.status || (batch ? "all" : defaultStatus),selected);
    if (selected) window.scrollTo(0,0);
  }
  window.NextCutReels={mount};
})();
