import InstallApp from "./InstallApp";
import { Component, lazy, Suspense, useContext, useState, useRef, useEffect } from "react";
import { Journey } from "./Journey";
import "./LandingPage.css";

const ShieldScene = lazy(() => import("./ShieldScene"));
class ShieldBoundary extends Component {
  state = {failed:false};
  static getDerivedStateFromError(){return {failed:true};}
  render(){return this.state.failed ? <div className="ss-fallback"/> : this.props.children;}
}

export default function LandingPage() {
  const [menuOpen, setMenuOpen] = useState(false);
  const toggle = useRef(null);
  useEffect(()=>{
    if(!menuOpen)return;
    function close(event){
      if(event.key==="Escape"){
        setMenuOpen(false);
        toggle.current?.focus();
      }
    }
    document.addEventListener("keydown",close);
    return ()=>document.removeEventListener("keydown",close);
  },[menuOpen]);
  const quiet = useContext(Journey)?.quiet;
  return (
    <main className="ss-landing" data-motion={quiet ? "off" : "on"}>
      <div className="ss-atmosphere" />

      <div className="ss-scene" aria-hidden="true">
        <ShieldBoundary>
          <Suspense fallback={<div className="ss-fallback"/>}><ShieldScene /></Suspense>
        </ShieldBoundary>
      </div>

      <header className="ss-navbar">
        <a href="/" className="ss-logo" style={{ letterSpacing: "0.16em", fontWeight: 500 }}>
          NEXORA
        </a>

        <button
          ref={toggle} className="ss-menu-button" aria-controls={menuOpen?"nx-menu":undefined}
          aria-label={menuOpen ? "Close menu" : "Open menu"}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen(!menuOpen)}
        >
          <span />
          <span />
        </button>

        {menuOpen && (
          <nav id="nx-menu" className="ss-menu" aria-label="Main">
            <a href="/#scanner">Scanner</a>
            <a href="/#history">History</a>
            <a href="/#community">Community</a>
            <a href="/#guidance">Safety Tips</a>
            <InstallApp/>
          </nav>
        )}
      </header>

      <section className="ss-content">
        <h1 className="ss-heading">
          <span>Think before</span>
          <span>you trust.</span>
        </h1>

        <a href="/#scanner" className="ss-start">
          Start scanning
          <span aria-hidden="true"><svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M3 13 13 3M4 3h9v9"/></svg></span>
        </a>
      </section>
    </main>
  );
}