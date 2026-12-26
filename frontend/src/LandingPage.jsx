import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import ShieldScene from "./ShieldScene";
import "./LandingPage.css";

export default function LandingPage() {
  const page = useRef(null);

  const [menuOpen, setMenuOpen] = useState(false);

  const [reducedMotion, setReducedMotion] = useState(
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );

  useEffect(() => {
    const media = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    );

    function handleChange(event) {
      setReducedMotion(event.matches);
    }

    media.addEventListener("change", handleChange);

    return () => {
      media.removeEventListener("change", handleChange);
    };
  }, []);

  useEffect(() => {
    if (false) return;

    const context = gsap.context(() => {
      gsap.from(".ss-navbar", {
        opacity: 0,
        y: -18,
        duration: 1,
        ease: "power3.out",
      });

      gsap.from(".ss-heading span", {
        opacity: 0,
        y: 45,
        duration: 1.2,
        stagger: 0.15,
        ease: "power3.out",
      });

      gsap.from(".ss-start", {
        opacity: 0,
        y: 15,
        duration: 0.9,
        delay: 0.5,
        ease: "power3.out",
      });

      gsap.from(".ss-scene", {
        opacity: 0,
        scale: 0.94,
        duration: 1.8,
        ease: "power2.out",
      });
    }, page);

    return () => context.revert();
  }, [reducedMotion]);

  return (
    <main className="ss-landing" ref={page}>
      <div className="ss-atmosphere" />

      <div className="ss-scene" aria-hidden="true">
        <ShieldScene reducedMotion={false} />
      </div>

      <header className="ss-navbar">
        <a href="/" className="ss-logo" style={{ letterSpacing: "0.16em", fontWeight: 500 }}>
          NEXORA
        </a>

        <button
          className="ss-menu-button"
          aria-label={menuOpen ? "Close menu" : "Open menu"}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen(!menuOpen)}
        >
          <span />
          <span />
        </button>

        {menuOpen && (
          <nav className="ss-menu">
            <a href="/#scanner">Scanner</a>
            <a href="/#history">History</a>
            <a href="/#community">Community</a>
            <a href="/#guidance">Safety Tips</a>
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
          <span>↗</span>
        </a>
      </section>
    </main>
  );
}