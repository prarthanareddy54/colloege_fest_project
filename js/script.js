document.addEventListener('DOMContentLoaded', () => {
  const menuToggle = document.querySelector('.menu-toggle');
  const navLinks = document.querySelector('.nav-links');
  menuToggle.addEventListener('click', () => {
    const isOpen = navLinks.classList.toggle('open');
    menuToggle.setAttribute('aria-expanded', isOpen);
  });
  document.querySelectorAll('.nav-links a').forEach(link => link.addEventListener('click', () => navLinks.classList.remove('open')));

  const revealObserver = new IntersectionObserver(entries => entries.forEach(entry => {
    if (entry.isIntersecting) { entry.target.classList.add('visible'); revealObserver.unobserve(entry.target); }
  }), { threshold: .12 });
  document.querySelectorAll('.reveal').forEach(el => revealObserver.observe(el));

  document.querySelectorAll('.filter').forEach(button => button.addEventListener('click', () => {
    document.querySelectorAll('.filter').forEach(item => item.classList.remove('active'));
    button.classList.add('active');
    const filter = button.dataset.filter;
    document.querySelectorAll('.event-card').forEach(card => {
      const matches = filter === 'all' || card.dataset.category === filter;
      card.style.display = matches ? '' : 'none';
    });
  }));

  const eventConfig = {
    'Hack the Loop': 80,
    'Frame of Mind': 40,
    'Rhythm & Riot': 120,
    'Logic Bomb': 60,
    'Poster Child': 40,
    'Campus After Dark': 200
  };
  const formEvent = document.querySelector('[name="event"]');
  const totalParticipants = document.querySelector('.stat-row strong:last-of-type');
  Object.keys(eventConfig).forEach(eventName => {
    if (![...formEvent.options].some(option => option.textContent === eventName)) {
      formEvent.add(new Option(eventName, eventName));
    }
  });
  document.querySelectorAll('.event-card').forEach(card => {
    const eventName = card.dataset.event;
    const count = document.createElement('div');
    count.className = 'participant-count';
    count.innerHTML = '<strong class="registered-count">0</strong> / <span>' + (eventConfig[eventName] || 0) + ' registered</span>';
    card.querySelector('.event-info').prepend(count);
    const actions = document.createElement('div');
    actions.className = 'event-actions';
    actions.innerHTML = '<button class="card-register" type="button">Register</button><button class="card-voucher" type="button">Download voucher</button>';
    card.append(actions);
    card.querySelector('.card-register').addEventListener('click', () => {
      const matchingOption = [...formEvent.options].find(option => option.textContent === eventName);
      if (matchingOption) formEvent.value = matchingOption.value;
      document.querySelector('[name="course"]').value = 'BCA';
      document.querySelector('#registration').scrollIntoView({ behavior: 'smooth' });
      document.querySelector('[name="studentName"]').focus();
    });
    card.querySelector('.card-voucher').addEventListener('click', openVoucherPrompt);
  });

  async function refreshEventCounts() {
    try {
      const response = await fetch('/api/events');
      if (!response.ok) throw new Error('Counts unavailable');
      const events = await response.json();
      let total = 0;
      events.forEach(event => {
        const card = document.querySelector(`[data-event="${CSS.escape(event.event)}"]`);
        if (!card) return;
        card.querySelector('.registered-count').textContent = event.registered;
        total += event.registered;
      });
      if (totalParticipants) totalParticipants.textContent = total + '+';
    } catch (error) {
      console.warn('Could not refresh event counts:', error.message);
    }
  }
  refreshEventCounts();

  const modal = document.querySelector('#event-modal');
  document.querySelectorAll('.event-open').forEach(button => button.addEventListener('click', () => {
    const card = button.closest('.event-card');
    document.querySelector('#modal-title').textContent = card.dataset.event;
    document.querySelector('#modal-description').textContent = card.dataset.description;
    document.querySelector('#modal-rules').textContent = card.dataset.rules;
    document.querySelector('#modal-team').textContent = card.dataset.team;
    document.querySelector('#modal-time').textContent = card.dataset.time;
    document.querySelector('#modal-venue').textContent = card.dataset.venue;
    modal.classList.add('open'); modal.setAttribute('aria-hidden', 'false');
  }));
  const closeModal = () => { modal.classList.remove('open'); modal.setAttribute('aria-hidden', 'true'); };
  document.querySelector('.modal-close').addEventListener('click', closeModal);
  modal.addEventListener('click', event => { if (event.target === modal) closeModal(); });
  document.querySelector('.modal-register').addEventListener('click', closeModal);

  const lightbox = document.querySelector('#lightbox');
  document.querySelectorAll('.gallery-item').forEach(item => item.addEventListener('click', () => {
    const image = document.querySelector('#lightbox-image'); image.src = item.dataset.image; image.alt = item.querySelector('img').alt;
    lightbox.classList.add('open'); lightbox.setAttribute('aria-hidden', 'false');
  }));
  const closeLightbox = () => { lightbox.classList.remove('open'); lightbox.setAttribute('aria-hidden', 'true'); };
  document.querySelector('.lightbox-close').addEventListener('click', closeLightbox);
  lightbox.addEventListener('click', event => { if (event.target === lightbox) closeLightbox(); });
  document.addEventListener('keydown', event => { if (event.key === 'Escape') { closeModal(); closeLightbox(); } });

  const form = document.querySelector('#registration-form');
  const message = document.querySelector('.form-message');
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!form.checkValidity()) { message.textContent = 'Please fill in the required fields to continue.'; message.style.color = 'var(--coral)'; form.reportValidity(); return; }
    const submitButton = form.querySelector('button[type="submit"]');
    submitButton.disabled = true;
    submitButton.textContent = 'Sending...';
    message.textContent = '';
    try {
      const formData = Object.fromEntries(new FormData(form));
      const response = await fetch('/api/registrations', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(formData) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Registration could not be completed.');
      message.textContent = result.message;
      message.style.color = 'var(--lime)';
      form.reset();
      refreshEventCounts();
    } catch (error) {
      message.textContent = error.message || 'Something went wrong. Please try again.';
      message.style.color = 'var(--coral)';
    } finally {
      submitButton.disabled = false;
      submitButton.innerHTML = 'Send registration <span>↗</span>';
    }
  });

  function openVoucherPrompt() {
    const email = window.prompt('Enter the email used for registration:');
    if (email) fetchVoucher(email.trim());
  }
  async function fetchVoucher(email) {
    try {
      const response = await fetch(`/api/vouchers?email=${encodeURIComponent(email)}`);
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Voucher not found.');
      const registration = result.registrations[0];
      const voucher = `NEXUS 2026\nREGISTRATION VOUCHER\n\nName: ${registration.student_name}\nCollege: ${registration.college}\nEvent: ${registration.event}\nEmail: ${registration.email}\n\nPresent this voucher at the registration desk.`;
      const shouldDownload = window.confirm(voucher + '\n\nPress OK to download your voucher.');
      if (shouldDownload) {
        const link = document.createElement('a');
        link.href = URL.createObjectURL(new Blob([voucher], { type: 'text/plain' }));
        link.download = `nexus-voucher-${registration.event.toLowerCase().replace(/\s+/g, '-')}.txt`;
        link.click();
        URL.revokeObjectURL(link.href);
      }
    } catch (error) {
      window.alert(error.message || 'We could not fetch your voucher.');
    }
  }

  const target = new Date('2027-04-03T09:00:00+05:30').getTime();
  const updateCountdown = () => {
    const distance = Math.max(0, target - Date.now());
    document.querySelector('#days').textContent = String(Math.floor(distance / 86400000)).padStart(2, '0');
    document.querySelector('#hours').textContent = String(Math.floor(distance / 3600000) % 24).padStart(2, '0');
    document.querySelector('#minutes').textContent = String(Math.floor(distance / 60000) % 60).padStart(2, '0');
    document.querySelector('#seconds').textContent = String(Math.floor(distance / 1000) % 60).padStart(2, '0');
  };
  updateCountdown(); setInterval(updateCountdown, 1000);

  const backTop = document.querySelector('#back-top');
  window.addEventListener('scroll', () => backTop.classList.toggle('show', window.scrollY > 500));
  backTop.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
});
