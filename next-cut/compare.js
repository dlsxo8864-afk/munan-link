"use strict";

// Both viewers use an animal-length reference edit. The segment map is for the original clock only.
window.NextCutCompare = (() => {
  function element(tag, className, text) {
    const value = document.createElement(tag);
    if (className) value.className = className;
    if (text !== undefined) value.textContent = text;
    return value;
  }
  function originalTime(segments, time) {
    if (!segments?.length) return null;
    const segment = segments.find(s => time < s.animal_end) || segments[segments.length-1];
    const duration = segment.animal_end - segment.animal_start;
    const progress = duration > 0 ? Math.max(0,Math.min(1,(time-segment.animal_start)/duration)) : 0;
    return segment.source_start + progress*(segment.source_end-segment.source_start);
  }
  function attach(animal, url, segments, label) {
    if (animal.closest(".sync-review")) return;
    const widget = element("section","sync-review");
    widget.setAttribute("aria-label","동물 시안과 사람 원작 동기 비교");
    const pair = element("div","sync-pair");
    const animalFrame = element("figure"), originalFrame = element("figure");
    const original = element("video");
    original.muted = original.defaultMuted = true;
    original.playsInline = true;
    original.preload = "auto";
    original.setAttribute("aria-label","사람 원작 비교 구간");
    animal.dataset.track = "animal";
    original.dataset.track = "original";
    animal.before(widget);
    animalFrame.append(element("figcaption","","동물 시안"), animal);
    originalFrame.append(element("figcaption","","사람 원작"), original);
    pair.append(animalFrame,originalFrame);
    const controls = element("div","sync-controls");
    const toggle = element("button","sync-toggle","함께 재생");
    toggle.type = "button";
    toggle.disabled = true;
    const sound = element("button","sync-sound");
    sound.type = "button";
    const soundLabel = () => {sound.textContent = animal.muted ? "소리 켜기" : "소리 끄기";};
    soundLabel();
    animal.addEventListener("volumechange",soundLabel);
    sound.onclick = () => {animal.muted = !animal.muted;};
    const seek = element("input","sync-seek");
    Object.assign(seek,{type:"range",min:"0",max:"0",step:"0.01",value:"0",disabled:true});
    seek.setAttribute("aria-label","두 영상 함께 탐색");
    const clock = element("output","sync-clock","0.0초");
    clock.setAttribute("aria-live","off");
    controls.append(toggle,sound,seek,clock);
    const message = element("p","sync-message","두 영상을 준비하는 중입니다…");
    message.setAttribute("role","status");
    widget.append(pair,controls,message);
    let frame = 0, broken = false;
    const syncClock = () => {
      const time = animal.currentTime;
      const old = originalTime(segments, time);
      seek.value = String(time);
      seek.setAttribute("aria-valuetext", `${time.toFixed(1)}초`);
      clock.value = `시안 ${time.toFixed(1)}초${Number.isFinite(old) ? " · 원작 " + old.toFixed(1) + "초" : ""}`;
    };
    function align(force = false) {
      if (!original.readyState) return;
      const wanted = Math.min(animal.currentTime, Number.isFinite(original.duration) ? original.duration : Infinity);
      const drift = wanted-original.currentTime;
      if (force || (!original.seeking && Math.abs(drift) > .11)) {
        if (Math.abs(drift) > .018) original.currentTime = wanted;
        original.playbackRate = animal.playbackRate;
      } else if (!original.seeking) {
        original.playbackRate = Math.max(.25, Math.min(4, animal.playbackRate + (Math.abs(drift) > .035 ? drift*.5 : 0)));
      }
    }
    function tick() {
      frame = 0;
      if (!widget.isConnected) { animal.pause(); original.pause(); return; }
      syncClock();
      if (!animal.paused && !broken) {
        align();
        frame = requestAnimationFrame(tick);
      }
    }
    function fail() {
      if (!widget.isConnected || broken) return;
      broken = true;
      animal.pause();
      original.pause();
      animal.controls = true;
      widget.dataset.state = "error";
      toggle.disabled = seek.disabled = true;
      message.textContent = "원작 비교 영상을 재생할 수 없습니다. 동물 시안은 개별 재생하거나 원문에서 비교하세요.";
      const retry = element("button","sync-retry","비교 다시 불러오기");
      retry.type = "button";
      retry.onclick = () => {
        broken = false;
        widget.dataset.state = "loading";
        animal.pause();
        message.textContent = "원작 영상을 다시 여는 중입니다…";
        original.load();
      };
      message.append(" ",retry);
    }
    function ready() {
      if (broken || !Number.isFinite(animal.duration) || !original.readyState) return;
      seek.max = String(animal.duration);
      toggle.disabled = seek.disabled = false;
      animal.controls = false;
      widget.dataset.state = "ready";
      message.textContent = label || "시안의 편집 박자에 맞춘 원작 구간입니다.";
      align(true); syncClock();
    }
    function playBoth() {
      if (broken || toggle.disabled) return;
      if (animal.ended) animal.currentTime = 0;
      align(true);
      Promise.all([animal.play(), original.play()]).catch(() => {
        if (!animal.paused && widget.isConnected) fail();
      });
    }
    toggle.onclick = () => { if (animal.paused) playBoth(); else { animal.pause(); original.pause(); } };
    seek.oninput = () => { animal.currentTime = Number(seek.value); align(true); syncClock(); };
    animal.addEventListener("play",() => {
      toggle.textContent = "함께 일시정지";
      if (!broken && !toggle.disabled && original.paused) original.play().catch(() => { if (!animal.paused) fail(); });
      if (!frame) frame = requestAnimationFrame(tick);
    });
    animal.addEventListener("pause",() => {
      original.pause();
      toggle.textContent = "함께 재생";
      if (frame) cancelAnimationFrame(frame);
      frame = 0; align(true); syncClock();
    });
    animal.addEventListener("seeking",() => { align(true); syncClock(); });
    animal.addEventListener("timeupdate",syncClock);
    animal.addEventListener("loadedmetadata",ready);
    original.addEventListener("loadedmetadata",ready);
    original.addEventListener("error",fail);
    original.src = url;
    ready();
    return widget;
  }
  return {attach,originalTime};
})();
