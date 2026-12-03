(() => {
  "use strict";
  const labels = {ready:"영상화 준비", hold:"확인 대기", reference:"연출 참고"};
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
  function card(item, portraits, remaining) {
    const article=node("article",null,"inbox-card");
    const meta=node("div",null,"inbox-meta");
    meta.append(node("strong",labels[item.status] || labels.hold));
    if (item.creator) meta.append(node("span",item.creator));
    const title=node("h2"); title.append(link(item.title || item.id,item.url));
    article.append(meta,title);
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
    const materials=node("details"); materials.append(node("summary","배역 · 지문 · 예상 비용"));
    const cast=node("ul");
    for (const animal of item.cast) {
      const li=node("li",[animal.name || animal.id,animal.role].filter(Boolean).join(" · "));
      const portrait=portraits.get(animal.id);
      if (portrait) li.append(" ",link("원화 받기",portrait,true));
      cast.append(li);
    }
    materials.append(cast,node("p",item.credits==null ? "예상 비용 미확인" : "예상 비용 "+item.credits+" 크레딧"));
    if (Number.isFinite(remaining) && Number.isFinite(item.credits)) {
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
  function mount(host,items,cast=[],remaining=null) {
    host.className="reel-inbox";
    host.replaceChildren(node("h1","받은 릴스"));
    const portraits=new Map(cast.map(a=>[a.id,a.image_url]));
    const filters=node("div",null,"inbox-filters"), list=node("div",null,"inbox-grid");
    const options=[["all","전체"],...Object.entries(labels)];
    function show(key) {
      for (const b of filters.children) b.setAttribute("aria-pressed",String(b.dataset.status===key));
      const rows=key==="all" ? items : items.filter(i=>i.status===key);
      list.replaceChildren(...rows.map(item=>card(item,portraits,remaining)));
      if (!rows.length) list.append(node("p",key==="all" ? "아직 받은 릴스가 없습니다." : labels[key]+" 상태인 릴스가 없습니다."));
    }
    for (const [key,label] of options) {
      const count=key==="all" ? items.length : items.filter(i=>i.status===key).length;
      const button=node("button",label+" "+count);
      button.type="button"; button.dataset.status=key; button.onclick=()=>show(key); filters.append(button);
    }
    host.append(filters,list); show(items.some(i=>i.status==="ready") ? "ready" : "all");
  }
  window.NextCutReels={mount};
})();
