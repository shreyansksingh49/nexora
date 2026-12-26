import { createRoot } from "react-dom/client";
import { useLayoutEffect, useRef, useState } from "react";
import "./index.css";
import App from "./App";
import LandingPage from "./LandingPage";
import { Journey, smooth } from "./Journey";
import "./Journey.css";

function Preview() {
  const track = useRef(null);
  const scanner = useRef(null);
  const progress = useRef(0);
  const [paused, setPaused] = useState(false);
  const [quiet, setQuiet] = useState(false);

  useLayoutEffect(() => {
    const rail = track.current;
    const panel = scanner.current;
    const stage = rail.firstElementChild;
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const mode = new URLSearchParams(location.search).get("motion");
    let frame = 0;
    let reduced;
    function update() {
      frame = 0;
      const distance = rail.offsetHeight - stage.offsetHeight;
      const p = reduced ? 0 : Math.min(1, Math.max(0,
        -rail.getBoundingClientRect().top / Math.max(1, distance)));
      progress.current = p;
      const fade = smooth(p, 0.02, 0.22);
      const reveal = reduced ? 1 : smooth(p, 0.79, 1);
      rail.style.setProperty("--copy", 1 - fade);
      rail.style.setProperty("--rise", (-22 * fade) + "px");
      rail.style.setProperty("--align", smooth(p, 0.19, 0.47) * 15 + "%");
      rail.style.setProperty("--scene", 1 - smooth(p, 0.78, 0.99));
      rail.inert = p >= 0.24;
      panel.style.opacity = reveal;
      panel.style.visibility = reveal > 0 ? "visible" : "hidden";
      panel.inert = reveal < 0.2;
      setPaused(reduced ? rail.getBoundingClientRect().bottom <= 0 : p >= 0.995);
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(update);
    }
    function configure() {
      reduced = mode === "off" || (media.matches && mode !== "on");
      setQuiet(reduced);
      rail.classList.toggle("nx-quiet", reduced);
      update();
    }
    configure();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    media.addEventListener("change", configure);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      media.removeEventListener("change", configure);
    };
  }, []);

  function skip(event) {
    if (!event.target.closest('a[href="/#scanner"]') || event.ctrlKey ||
      event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const panel = scanner.current;
    window.scrollTo({top: panel.getBoundingClientRect().top + window.scrollY,
      behavior: "instant"});
    requestAnimationFrame(() => requestAnimationFrame(() => {
      panel.focus({preventScroll:true});
    }));
  }

  return (
    <Journey.Provider value={{progress, paused, quiet}}>
      <div className="nx-track" ref={track} onClick={skip}>
        <div className="nx-stage"><LandingPage /></div>
      </div>
      <div className="nx-app" ref={scanner} tabIndex={-1}>
        <App />
      </div>
    </Journey.Provider>
  );
}
createRoot(document.getElementById("root")).render(<Preview />);
