(() => {
  "use strict";
  const names={action:"행동",order:"순서",timing:"타이밍",payoff:"반전",framing:"구도"};
  const number=new Intl.NumberFormat("ko-KR");
  const date=new Intl.DateTimeFormat("ko-KR",{timeZone:"Asia/Seoul",month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit",hour12:false});
  function el(tag,text,cls) {
    const node=document.createElement(tag);
    if (text!=null) node.textContent=text;
    if (cls) node.className=cls;
    return node;
  }
  function button(text,fn) {
    const b=el("button",text); b.type="button"; b.onclick=fn; return b;
  }
  function firstFrame(board,resolve) {
    const dialog=el("dialog",null,"pick-dialog"), label=el("h2",board.title+" · 영상 첫 장면");
    dialog.setAttribute("aria-label",label.textContent);
    const close=button("닫기",()=>dialog.close());
    const status=el("p","첫 장면을 여는 중…"); status.setAttribute("role","status");
    dialog.append(close,label,status); document.body.append(dialog);
    dialog.addEventListener("close",()=>dialog.remove(),{once:true}); dialog.showModal();
    async function load() {
      try {
        const url=await resolve(board.reference);
        const img=el("img"); img.alt=board.title+" 영상 참조용 첫 장"; img.src=url; await img.decode();
        if (!dialog.isConnected) return;
        const save=el("a","첫 장면 PNG 저장"); save.download=board.id+"-first-frame.png"; save.href=url;
        status.replaceWith(img,save);
      } catch {
        status.replaceChildren(button("첫 장면 다시 열기",load));
      }
    }
    load();
  }
  function mount(host,ranking,boards,options) {
    host.classList.add("pick-list");
    host.replaceChildren();
    const rows=ranking?.rows || [];
    if (!rows.length) { host.append(el("p","컷별 원작 대조가 끝난 콘티가 여기에 모입니다.")); return; }
    const byId=new Map(boards.map(b=>[b.id,b]));
    const explain=el("details"), cost=ranking.estimate;
    explain.append(el("summary","순위와 예상 크레딧 산정 방법"),
      el("p","모든 컷과 다섯 항목이 80점 이상인 편이 먼저입니다. 보완할 편끼리는 남은 컷 수와 항목 수를 먼저 비교합니다. 같은 조건에서는 충실도 평균 50%, 이 목록 최고 조회수 대비 원문 조회수 30%, AI 배역 적합도 20%를 합산합니다."),
      el("p",cost?.samples ? "영상 한 편은 8초·720p 기준입니다. 같은 설정으로 제작한 "+cost.samples+"편의 실제 사용액 중앙값을 표시합니다. 제작할 때는 새 견적으로 확인하세요." : "같은 설정으로 제작한 영상이 생기면 예상 크레딧을 표시합니다."));
    const table=el("table"); table.setAttribute("role","table"); table.setAttribute("aria-label","제작 추천 순위");
    const head=table.createTHead().insertRow();
    const labels=["순위 · 사람 원작","원문 조회수","충실도","배역 적합도","예상 크레딧"];
    labels.forEach(t=>{const th=el("th",t);th.scope="col";head.append(th);});
    const body=table.createTBody();
    for (const row of rows) {
      const board=byId.get(row.board); if (!board) continue;
      const tr=body.insertRow(); tr.dataset.pick=board.id;
      function cell(label) {
        const td=tr.insertCell(); td.dataset.label=label; return td;
      }
      const title=cell(labels[0]);
      const original=el("a",board.source_title+" ↗");
      original.href=board.source_url; original.target="_blank"; original.rel="noopener noreferrer";
      const heading=el("strong",row.rank+"위 · ");
      heading.append(original);
      title.append(heading);
      if (row.source_payoff) title.append(el("p",row.source_payoff,"pick-premise"));
      title.append(el("small","동물 재연안 · "+board.title+" ("+board.cast_names.join(" · ")+")"));
      const actions=el("div",null,"pick-actions");
      actions.append(button("원작과 콘티 비교",()=>options.open(board.id)));
      if (row.rank<=3) {
        const first=button("영상 첫 장면",()=>firstFrame(board,options.resolve)); first.dataset.firstPng=board.id;
        actions.append(first);
      }
      title.append(actions);
      const views=cell(labels[1]), source=el("a",number.format(row.views)+"회");
      source.href=board.source_url; source.target="_blank"; source.rel="noopener noreferrer";
      source.setAttribute("aria-label",board.source_title+" 원문 · "+source.textContent);
      views.append(source,el("small",date.format(new Date(row.observed_at))+" KST 관측"));
      const quality=cell(labels[2]), breakdown=el("details");
      breakdown.append(el("summary",row.fidelity.toFixed(1)+"점"),el("p",Object.entries(names).map(([k,v])=>v+" "+row.scores[k]).join(" · ")));
      quality.append(breakdown,el("small",row.passed?"모든 컷·항목 80점 이상":
        [row.weak_cuts.length ? row.weak_cuts.join("·")+"컷" : "",row.weak_criteria.map(k=>names[k]).join("·")].filter(Boolean).join(" / ")+" 보완"));
      const casting=cell(labels[3]), why=el("details");
      why.append(el("summary",row.cast_fit+"점"),el("p",row.cast_reason)); casting.append(why);
      cell(labels[4]).append(el("strong",row.estimated_credits==null ? "산정 전" : number.format(row.estimated_credits)+" cr"));
    }
    host.append(explain,table);
  }
  window.NextCutPicks={mount};
})();
