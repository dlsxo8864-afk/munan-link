(() => {
  "use strict";
  const labels = {action:"행동", order:"순서", timing:"타이밍", payoff:"반전", framing:"구도"};
  const el = (tag, value, cls) => {
    const node = document.createElement(tag);
    if (value != null) node.textContent = value;
    if (cls) node.className = cls;
    return node;
  };
  const button = (text, action) => {
    const control = el("button",text);
    control.type = "button";
    control.onclick = action;
    return control;
  };
  function matchesEpisode(board, episode) {
    if (!episode || board.source_id !== (episode.source?.id || episode.source_id)) return false;
    if (board.episode_id) return board.episode_id === episode.id.replace(/^demo-/,"");
    const cast=episode.cast || [];
    return cast.length===board.cast.length && cast.every((animal,i) =>
      typeof animal==="string" ? animal===board.cast_names[i] : animal.id===board.cast[i]);
  }
  function enlarge(src, text) {
    const dialog = el("dialog",null,"picture-zoom");
    dialog.setAttribute("aria-label",text);
    const img = el("img"); img.src = src; img.alt = text;
    dialog.append(button("확대 닫기",() => dialog.close()),img);
    document.body.append(dialog);
    dialog.addEventListener("close",() => dialog.remove(),{once:true});
    dialog.showModal();
  }
  function figure(label, key, description, resolve) {
    const wrap = el("figure"), frame = el("div",null,"picture-frame");
    wrap.append(el("figcaption",label),frame,el("p",description,"picture-caption"));
    const load = async () => {
      frame.replaceChildren(el("span","그림을 여는 중…"));
      try {
        const src = await resolve(key);
        const image = el("img"); image.src = src; image.alt = description;
        await image.decode();
        const zoom = button("",() => enlarge(src,label + " · " + description));
        zoom.setAttribute("aria-label",label + " 확대 · " + description);
        zoom.append(image); frame.replaceChildren(zoom);
      } catch {
        frame.replaceChildren(button("그림 다시 열기",load));
      }
    };
    load();
    return wrap;
  }
  function mount(host, boards, options = {}) {
    if (!boards?.length) return;
    const resolve = options.resolve || (key => key);
    let board = boards.find(b => b.id === options.boardId) || boards[0];
    let step = Number(options.step) || 1;
    const picker = el("select");
    for (const b of boards) {
      const option = el("option",b.title + (b.supplement ? " · 반전 보완" : "")); option.value=b.id;
      picker.append(option);
    }
    const choose = el("label","콘티 선택"); choose.append(picker);
    const heading = el("h2"), reason = el("p"), meta = el("p",null,"picture-meta");
    const status = el("strong"); status.setAttribute("aria-live","polite");
    const previous = button("← 이전 컷",() => change(step-1));
    const next = button("다음 컷 →",() => change(step+1));
    const toolbar = el("div",null,"picture-controls"); toolbar.append(previous,status,next);
    const comparison = el("div",null,"picture-pair");
    const staging = el("p",null,"picture-meta");
    const grade=el("details",null,"cut-assessment"), gradeLabel=el("summary"), gradeBody=el("p");
    grade.append(gradeLabel,gradeBody);
    const review = el("details",null,"picture-review"), reviewBody = el("div");
    review.append(el("summary","AI 콘티의 다섯 항목 점수"),reviewBody);
    const link = el("a","원작 쇼츠 열기 ↗"); link.target="_blank"; link.rel="noopener noreferrer";
    const video = button("기존 동물 영상 보기",() => options.play?.(board));
    const download = button("첫 장면 PNG 저장",async () => {
      const requested = board;
      try {
        const url = await resolve(requested.reference);
        const a = el("a"); a.href=url; a.download=requested.id+"-first-frame.png";
        host.append(a); a.click(); a.remove();
      } catch { saveStatus.textContent="첫 장면을 받지 못했습니다. 저장 버튼을 다시 눌러 주세요."; }
    });
    const saveStatus = el("span"); saveStatus.setAttribute("role","status");
    const actions = el("div",null,"picture-actions"); actions.append(download,video,link,saveStatus);
    const studioLink=el("a","이 콘티의 제작실 열기");
    if (options.studioHref) actions.prepend(studioLink);
    host.classList.add("picture-board");
    host.replaceChildren(choose,meta,heading,reason,toolbar,comparison,staging,grade,review,actions);
    function change(value,notify=true) {
      step=Math.max(1,Math.min(board.beats.length,Math.trunc(value)||1));
      const beat=board.beats[step-1];
      const stamp=beat.at+"초";
      host.dataset.board=board.id; host.dataset.step=String(step);
      status.textContent=step+"/"+board.beats.length+"컷 · 원작 "+stamp+(beat.at===board.payoff_at?" · 반전":"");
      const focused=document.activeElement;
      previous.disabled=step===1; next.disabled=step===board.beats.length;
      if (focused===next && next.disabled) previous.focus({preventScroll:true});
      if (focused===previous && previous.disabled) next.focus({preventScroll:true});
      comparison.replaceChildren(figure("사람 원작",beat.source,beat.who+" · "+beat.action,resolve),
                                 figure("동물 AI 콘티",beat.image,beat.observation || beat.performance,resolve));
      staging.textContent="원작 구도 · "+beat.framing;
      grade.hidden=beat.cut_score==null;
      grade.open=false;
      if (!grade.hidden) {
        gradeLabel.textContent="이 컷 "+beat.cut_score+"점"+(beat.corrected?" · 보정 전 "+beat.initial_score+"점":
          beat.repair_status==="failed"?" · 보정 실패":beat.repair_status==="skipped"?" · 추가 보정 생략":"")+(beat.cut_score<80?" · 보완 필요":"");
        gradeBody.textContent=Object.keys(labels).map(k=>labels[k]+" "+beat.cut_scores[k]).join(" · ")+
          (beat.cut_score<80?" / "+beat.correction:"");
      }
      if (notify) options.onChange?.(board.id,step);
    }
    function open(value,notify) {
      picker.value=board.id; heading.textContent=board.title; reason.textContent=board.reason;
      meta.textContent="무료 콘티 그림 · AI 생성 · "+board.cast_names.join(" · ");
      link.href=board.source_url; saveStatus.textContent="";
      if (options.studioHref) {
        const href=options.studioHref(board);
        if (href) studioLink.href=href; else studioLink.removeAttribute("href");
        studioLink.hidden=!href;
      }
      video.hidden=!options.hasVideo?.(board);
      review.open=false;
      const score=board.review;
      const revise=Object.keys(labels).filter(key=>score.criteria[key].score<score.threshold);
      review.querySelector("summary").textContent="AI 콘티의 다섯 항목 점수"+(revise.length?" · "+revise.map(k=>labels[k]).join("·")+" 보완":"");
      const explanation=el("p","정지 그림과 원작을 같은 시각에 대조한 점수입니다. 타이밍은 해당 순간의 자세와 반전 위치를 평가합니다.");
      const list=el("ul");
      for (const [key,label] of Object.entries(labels)) {
        const row=score.criteria[key], li=el("li");
        li.append(el("strong",label+" "+row.score+"점"),el("span",row.note+" ("+row.pairs.join("·")+"컷)"));list.append(li);
      }
      reviewBody.replaceChildren(explanation,list,el("p",score.summary));
      change(value,notify);
    }
    picker.onchange=() => { board=boards.find(b=>b.id===picker.value); open(1,true); };
    open(step,false);
  }
  function savedPair(host, path, beat) {
    const direct=key=>key;
    host.replaceChildren(figure("사람 원작",path+"/source",beat.who+" · "+beat.action,direct),
                         figure("동물 AI 콘티",path+"/animal",beat.performance,direct));
  }
  window.NextCutBoards = {mount,savedPair,matchesEpisode};
})();
