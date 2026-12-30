import { Connectivity } from "./InstallApp";
import { Overview } from "./NexoraFlow";
import { createRoot } from "react-dom/client";
import { useLayoutEffect, useRef, useState } from "react";
import "./index.css";
import LandingPage from "./LandingPage";
import { lazy, Suspense, Component } from "react";
import "./NexoraBoot.css";
const App = lazy(() => import("./App"));
class LandingBoundary extends Component {
  state = {failed:false};
  static getDerivedStateFromError(){return {failed:true}}
  render(){
    return this.state.failed
      ? this.props.fallback ?? <div className="nxb"><span>NEXORA</span><a style={{color:"inherit",letterSpacing:0}} href="#scanner">Open scanner →</a></div>
      : this.props.children;
  }
}
import { Journey, smooth } from "./Journey";
import "./Journey.css";

function HomeJourney() {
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
      const nxCompactJourney = window.innerWidth <= 768;
      const reveal = reduced ? 1 : nxCompactJourney ? smooth(p, 0.64, 0.88) : smooth(p, 0.79, 1);
      rail.style.setProperty("--copy", 1 - fade);
      rail.style.setProperty("--rise", (-22 * fade) + "px");
      rail.style.setProperty("--align", smooth(p, 0.19, 0.47) * 15 + "%");
      rail.style.setProperty("--scene", 1 - smooth(p, 0.78, 0.99));
      stage.inert = p >= 0.24;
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
    const link=event.target.closest("a[href]");
    if(!link || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const hash=link.hash;
    if(["#scanner","#history","#community","#guidance"].includes(hash)){
      event.preventDefault();
      window.location.hash=hash;
    } else if(link.getAttribute("href")==="/"){
      event.preventDefault();
      window.scrollTo({top:0,behavior:"instant"});
    }
  }

  return (
    <Journey.Provider value={{progress, paused, quiet}}>
      <div className="nx-track" ref={track} onClick={skip}>
        <div className="nx-stage"><LandingBoundary>
          <Suspense fallback={<div className="nxb" role="status" aria-label="Loading NEXORA"><img src="/nexora.svg" alt=""/>NEXORA</div>}>
            <LandingPage />
          </Suspense>
        </LandingBoundary></div>
      </div>
      <div className="nf-overview" ref={scanner} tabIndex={-1}>
        <Overview />
        <div className="nf-exit" aria-hidden="true">Opening scanner &#8595;</div>
      </div>
    </Journey.Provider>
  );
}
function inWorkspace(){
  return ["#scanner","#history","#community","#guidance"].includes(location.hash);
}
function NexoraRouter(){
  const [work,setWork]=useState(inWorkspace);
  const panel=useRef(null);
  const [visited,setVisited]=useState(inWorkspace);
  useLayoutEffect(()=>{
    const sync=()=>{ const active=inWorkspace(); if(active)setVisited(true); setWork(active); };
    const previous=history.scrollRestoration;
    history.scrollRestoration="manual";
    window.addEventListener("hashchange",sync);
    return ()=>{window.removeEventListener("hashchange",sync);history.scrollRestoration=previous};
  },[]);
  useLayoutEffect(()=>{
    window.scrollTo({top:0,behavior:"instant"});
    if(work){
      panel.current.focus({preventScroll:true});
      return;
    }
    const end=document.querySelector(".nf-exit");
    let last=window.scrollY;
    function advance(){
      const y=window.scrollY;
      if(y>last && y>0 && end.getBoundingClientRect().bottom<=window.innerHeight+3 && !inWorkspace()){
        location.hash="scanner";
      }
      last=y;
    }
    window.addEventListener("scroll",advance,{passive:true});
    return ()=>window.removeEventListener("scroll",advance);
  },[work]);
  return <>
    <Connectivity/>
    {!work && <HomeJourney/>}
    <div className="nx-app nf-work" hidden={!work} ref={panel} tabIndex={-1}>
      {(work || visited) && <LandingBoundary fallback={<div className="nxb"><a href="/">Reload NEXORA</a></div>}>
        <Suspense fallback={<div className="nxb" role="status">NEXORA</div>}><App/></Suspense>
      </LandingBoundary>}
    </div>
  </>;
}
createRoot(document.getElementById("root")).render(<NexoraRouter/>);
