/** Fondo de marca (brillo + grilla) para pantallas de acceso. */
export function BrandBackdrop() {
  return (
    <>
      <div
        aria-hidden
        className="pointer-events-none absolute -top-48 left-1/2 -z-10 h-[36rem] w-[60rem] -translate-x-1/2 rounded-full opacity-20 blur-3xl"
        style={{ backgroundImage: "var(--brand-gradient)" }}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 [background-image:linear-gradient(to_right,var(--border)_1px,transparent_1px),linear-gradient(to_bottom,var(--border)_1px,transparent_1px)] [mask-image:radial-gradient(ellipse_at_center,black_20%,transparent_70%)] [background-size:56px_56px]"
      />
    </>
  );
}

export function BrandName({ className = "" }: { className?: string }) {
  return (
    <span
      className={`bg-clip-text font-heading font-semibold text-transparent ${className}`}
      style={{ backgroundImage: "var(--brand-gradient)" }}
    >
      [NOMBRE]
    </span>
  );
}
