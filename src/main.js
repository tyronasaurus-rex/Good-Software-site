import './style.css';
import { initField } from './field.js';

initPageNav();
initContactForm();
initField();

function initPageNav() {
  const header = document.querySelector('.site-header');
  const nav = header ? header.querySelector('nav') : null;
  if (!header || !nav) return;

  const links = [...nav.querySelectorAll('a[href^="#"]')];

  const setOffset = () => {
    const height = Math.ceil(header.getBoundingClientRect().height);
    document.documentElement.style.setProperty('--header-offset', `${height + 16}px`);
  };

  const setCurrent = (id) => {
    for (const link of links) {
      const on = id && link.getAttribute('href') === `#${id}`;
      if (on) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
  };

  const syncHash = () => {
    const id = location.hash.slice(1);
    const known = links.some((link) => link.getAttribute('href') === `#${id}`);
    setCurrent(known ? id : null);
  };

  setOffset();
  syncHash();
  window.addEventListener('resize', setOffset);
  window.addEventListener('hashchange', syncHash);

  document.addEventListener('click', (event) => {
    const link = event.target.closest('a[href^="#"]');
    if (!link) return;
    const id = link.getAttribute('href').slice(1);
    const target = document.getElementById(id);
    if (!target) return;

    if (link.closest('.site-header nav')) setCurrent(id);
    else if (id === 'top') setCurrent(null);

    if (event.detail !== 0) return;
    const heading = target.querySelector('h1, h2');
    const focusTarget = heading || target;
    if (!focusTarget.hasAttribute('tabindex')) focusTarget.setAttribute('tabindex', '-1');
    window.setTimeout(() => focusTarget.focus({ preventScroll: true }), 0);
  });
}

function initContactForm() {
  const form = document.querySelector('.contact-form');
  if (!form) return;

  const status = form.querySelector('.form-status');
  const button = form.querySelector('button[type="submit"]');

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    status.textContent = '';
    status.removeAttribute('data-state');
    if (!form.reportValidity()) return;

    const data = new FormData(form);
    if (String(data.get('_honey') || '').trim()) return;

    const name = String(data.get('name')).trim();
    const email = String(data.get('email')).trim();
    const message = String(data.get('message')).trim();
    const subject = 'Good Software — new message';
    const body = `Name: ${name}\nEmail: ${email}\n\n${message}`;
    const mailto = `mailto:tbkearsley@gmail.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

    button.disabled = true;
    window.location.href = mailto;
    status.textContent = 'Your email app is opening with this note. Send it there and it will reach us.';
    window.setTimeout(() => {
      button.disabled = false;
    }, 1200);
  });
}
