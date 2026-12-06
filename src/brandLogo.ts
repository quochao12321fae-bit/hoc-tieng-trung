import brandLogoUrl from './assets/brand-logo.png';

function applyBrandLogo(): void {
  const imgs = document.querySelectorAll<HTMLImageElement>('img[data-brand-logo="true"]');
  imgs.forEach((img) => {
    img.src = brandLogoUrl;
    img.style.display = 'block';
    const next = img.nextElementSibling as HTMLElement | null;
    if (next && (next.classList.contains('app-logo-fallback') || next.classList.contains('app-logo-hero-fallback'))) {
      next.style.display = 'none';
    }
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', applyBrandLogo, { once: true });
} else {
  applyBrandLogo();
}
