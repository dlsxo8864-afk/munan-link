(() => {
  "use strict";

  const mounted = new WeakMap();
  const node = (tag, className, text) => {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text != null) element.textContent = text;
    return element;
  };

  function button(action, label) {
    const element = node("button", "qr-button", label);
    element.type = "button";
    element.dataset.action = action;
    return element;
  }

  function seconds(value) {
    return Number.isFinite(value) && value > 0
      ? value.toLocaleString("ko-KR", {maximumFractionDigits: 1}) + "초" : "";
  }

  function mount(host, {items, selectedId, resolveAsset, onSelect, makeLink, openDetail}) {
    mounted.get(host)?.();
    const clips = items.filter(item => item.id && item.asset);
    const selected = clips.find(item => item.id === selectedId);
    const root = node("section", "quick-review");
    const player = node("div", "qr-player");
    let video;
    let disposed = false;
    let attempt = 0;

    function stopVideo() {
      if (!video) return;
      video.onerror = video.onplaying = video.onvolumechange = null;
      video.autoplay = false;
      video.pause();
      video.removeAttribute("src");
      video.load();
    }
    function cleanup() {
      if (disposed) return;
      disposed = true;
      stopVideo();
      root.remove();
      mounted.delete(host);
    }
    mounted.set(host, cleanup);
    host.replaceChildren(root);
    root.append(player);

    if (selected) {
      const heading = node("div", "qr-heading");
      heading.append(node("h1", null, selected.title), node("span", "qr-duration", seconds(selected.seconds)));
      const stage = node("div", "qr-stage");
      const overlay = node("div", "qr-overlay");
      const status = node("p");
      status.setAttribute("role", "status");
      const play = button("play", "재생");
      const retry = button("retry", "다시 시도");
      overlay.append(status, play, retry);
      const controls = node("div", "qr-controls");
      const sound = button("sound", "소리 켜기");
      const copy = button("copy-link", "이 영상 링크 복사");
      controls.append(sound, copy);
      if (typeof openDetail === "function") {
        const detail = button("detail", "제작 내용 보기");
        detail.onclick = () => openDetail(selected.id);
        controls.append(detail);
      }
      player.append(heading, stage, controls);
      const feedback = node("p", "qr-feedback");
      feedback.setAttribute("role", "status");
      const linkField = node("input", "qr-link-field");
      linkField.type = "text";
      linkField.readOnly = true;
      linkField.hidden = true;
      linkField.setAttribute("aria-label", "현재 영상 검수 링크");
      player.append(feedback, linkField);
      if (selected.note) player.append(node("p", "qr-note", selected.note));
      copy.onclick = async () => {
        const url = makeLink(selected.id);
        try {
          await navigator.clipboard.writeText(url);
          if (disposed) return;
          feedback.textContent = "이 영상의 검수 링크를 복사했습니다.";
          linkField.hidden = true;
        } catch {
          if (disposed) return;
          feedback.textContent = "아래 주소를 선택해 복사하세요.";
          linkField.value = url;
          linkField.hidden = false;
          linkField.focus();
          linkField.select();
        }
      };

      function overlayState(mode) {
        overlay.dataset.mode = mode;
        overlay.hidden = mode === "playing";
        play.hidden = mode !== "gesture";
        retry.hidden = mode !== "error";
        status.textContent = ({
          loading: "영상을 여는 중입니다.",
          gesture: "재생 버튼을 누르면 시작합니다.",
          error: "영상을 열 수 없습니다. 연결을 확인한 뒤 다시 시도하세요."
        })[mode] || "";
        sound.disabled = mode === "loading" || mode === "error";
      }
      async function load() {
        const token = ++attempt;
        stopVideo();
        const media = node("video");
        video = media;
        media.dataset.id = selected.id;
        media.setAttribute("aria-label", selected.title);
        media.controls = true;
        media.defaultMuted = true;
        media.muted = true;
        media.playsInline = true;
        media.autoplay = true;
        stage.replaceChildren(media, overlay);
        overlayState("loading");
        sound.textContent = "소리 켜기";
        const current = () => !disposed && attempt === token;
        let hasPlayed = false;
        media.onplaying = () => {
          if (!current()) return;
          hasPlayed = true;
          overlayState("playing");
        };
        media.onerror = () => { if (current()) overlayState("error"); };
        media.onvolumechange = () => {
          if (current()) sound.textContent = media.muted || media.volume === 0 ? "소리 켜기" : "소리 끄기";
        };
        async function start() {
          try {
            await media.play();
            if (current()) overlayState("playing");
          } catch (error) {
            if (!current()) return;
            overlayState(!media.error && ["NotAllowedError", "AbortError"].includes(error.name) ? "gesture" : "error");
          }
        }
        play.onclick = start;
        sound.onclick = () => {
          if (media.muted || media.volume === 0) {
            media.muted = false;
            if (media.volume === 0) media.volume = 1;
            if (media.ended) {
              media.currentTime = 0;
              start();
            } else if (!play.hidden) start();
          } else {
            media.muted = true;
          }
        };
        try {
          const clip = resolveAsset(selected.asset);
          if (selected.poster) {
            Promise.resolve().then(() => current() && resolveAsset(selected.poster)).then(url => {
              if (url && current() && !hasPlayed) media.poster = url;
            }).catch(() => {});
          }
          const url = await clip;
          if (!current()) return;
          media.src = url;
          await start();
        } catch {
          if (current()) overlayState("error");
        }
      }
      retry.onclick = load;
      load();
    } else {
      player.append(node("h1", null, "영상 검수"));
      const message = clips.length
        ? "이 링크에 연결된 영상을 찾을 수 없습니다. 아래 목록에서 영상을 선택하세요."
        : "검수할 영상이 아직 없습니다.";
      player.append(node("p", "qr-note", message));
    }

    if (clips.length) {
      const panel = node("section", "qr-list-panel");
      panel.append(node("h2", null, "영상 목록"));
      const list = node("ul", "qr-list");
      for (const item of clips) {
        const row = node("li");
        const link = node("a", "qr-item");
        link.href = makeLink(item.id);
        link.dataset.clip = item.id;
        if (item === selected) link.setAttribute("aria-current", "true");
        link.append(node("span", null, item.title), node("span", "qr-duration", seconds(item.seconds)));
        link.onclick = event => {
          if (event.button || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
          event.preventDefault();
          if (item !== selected) {
            ++attempt;
            stopVideo();
            onSelect(item.id);
          }
          window.scrollTo(0, 0);
        };
        row.append(link);
        list.append(row);
      }
      panel.append(list);
      root.append(panel);
    }
    return cleanup;
  }

  window.NextCutQuickReview = {mount};
})();
